-- ============================================================
-- TimeFlux – Supabase Schema
-- Ejecutar este SQL completo en: Supabase → SQL Editor → New Query → Run
-- ============================================================

-- ─────────────────────────────────────────────
-- 0. FUNCIONES DE SEGURIDAD (Evitan recursividad infinita en RLS)
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_admin_or_manager()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles 
    WHERE id = auth.uid() AND role IN ('admin', 'manager')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles 
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─────────────────────────────────────────────
-- 1. TABLA: user_profiles
-- Almacena datos del perfil de cada usuario
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_profiles (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  TEXT NOT NULL DEFAULT '',
  email      TEXT NOT NULL DEFAULT '',
  role       TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('employee', 'manager', 'admin')),
  department TEXT DEFAULT 'Sin asignar',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Habilitar Row Level Security
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para user_profiles
CREATE POLICY "Authenticated users can view profiles"
  ON user_profiles FOR SELECT
  USING ( auth.role() = 'authenticated' );

CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins can update any profile"
  ON user_profiles FOR UPDATE
  USING ( public.is_admin() );

-- ─────────────────────────────────────────────
-- 2. TABLA: time_events
-- Registro de fichajes (event-sourcing)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS time_events (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type          TEXT NOT NULL CHECK (event_type IN ('clock_in', 'clock_out', 'pause_start', 'pause_end')),
  server_timestamp    TIMESTAMPTZ NOT NULL DEFAULT now(),
  client_timestamp    TIMESTAMPTZ,
  is_system_generated BOOLEAN NOT NULL DEFAULT false,
  created_by          UUID REFERENCES auth.users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índice para consultas frecuentes por usuario + fecha
CREATE INDEX IF NOT EXISTS idx_time_events_user_date 
  ON time_events (user_id, server_timestamp DESC);

ALTER TABLE time_events ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para time_events
CREATE POLICY "Users can view own events"
  ON time_events FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all events"
  ON time_events FOR SELECT
  USING ( public.is_admin_or_manager() );

CREATE POLICY "Users can insert own events"
  ON time_events FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can insert events for anyone"
  ON time_events FOR INSERT
  WITH CHECK ( public.is_admin_or_manager() );

-- ─────────────────────────────────────────────
-- 3. TABLA: correction_requests
-- Solicitudes de corrección de fichaje
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS correction_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_event_type TEXT NOT NULL CHECK (requested_event_type IN ('clock_in', 'clock_out', 'pause_start', 'pause_end')),
  requested_timestamp  TIMESTAMPTZ NOT NULL,
  reason               TEXT NOT NULL DEFAULT '',
  status               TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by          UUID REFERENCES auth.users(id),
  reviewed_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_corrections_user 
  ON correction_requests (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_corrections_status 
  ON correction_requests (status);

ALTER TABLE correction_requests ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para correction_requests
CREATE POLICY "Users can view own corrections"
  ON correction_requests FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all corrections"
  ON correction_requests FOR SELECT
  USING ( public.is_admin_or_manager() );

CREATE POLICY "Users can insert own corrections"
  ON correction_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can update corrections"
  ON correction_requests FOR UPDATE
  USING ( public.is_admin_or_manager() );

-- ─────────────────────────────────────────────
-- 4. TABLA: audit_logs
-- Registro de auditoría (solo lectura para admins)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action      TEXT NOT NULL,
  table_name  TEXT NOT NULL,
  record_id   TEXT,
  user_id     UUID REFERENCES auth.users(id),
  old_data    JSONB,
  new_data    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_date 
  ON audit_logs (created_at DESC);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Only admins can view audit logs"
  ON audit_logs FOR SELECT
  USING ( public.is_admin_or_manager() );

CREATE POLICY "System can insert audit logs"
  ON audit_logs FOR INSERT
  WITH CHECK (true);

-- ─────────────────────────────────────────────
-- 5. TRIGGER: Crear perfil automáticamente al registrarse
-- Cuando un usuario se registra vía auth.signUp(), se crea
-- automáticamente su fila en user_profiles
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.email, '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Eliminar trigger si ya existía (para re-ejecuciones seguras)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ─────────────────────────────────────────────
-- 6. TRIGGER: Auditoría automática de cambios de rol
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.audit_role_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    INSERT INTO public.audit_logs (action, table_name, record_id, user_id, old_data, new_data)
    VALUES (
      'Cambio de rol',
      'user_profiles',
      NEW.id::TEXT,
      auth.uid(),
      jsonb_build_object('role', OLD.role),
      jsonb_build_object('role', NEW.role)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_role_change ON user_profiles;

CREATE TRIGGER on_role_change
  AFTER UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_role_change();
