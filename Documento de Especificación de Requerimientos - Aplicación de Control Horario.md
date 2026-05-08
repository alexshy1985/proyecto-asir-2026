# **Documento de Especificación de Requerimientos (SRS)**

## **Aplicación Web de Control Horario**

Este documento define los requisitos funcionales, no funcionales, arquitectónicos y legales para el desarrollo de una aplicación web de control de presencia laboral utilizando Supabase como infraestructura principal. El enfoque es estrictamente técnico, contemplando la viabilidad operativa, riesgos de implementación y el marco legal aplicable.

## **1\. Contexto Legal y Limitaciones Operativas (Caso España)**

La herramienta no es solo un gestor de tiempo, sino un sistema de cumplimiento legal. Según el Real Decreto-ley 8/2019 (modificación del Estatuto de los Trabajadores), existen exigencias ineludibles que dictan la arquitectura de la base de datos:

* **Inmutabilidad y Trazabilidad:** Los registros no pueden ser alterados de forma silenciosa por el empleado o el empleador. Cualquier modificación de un fichaje olvidado debe dejar un rastro de auditoría (quién, cuándo y por qué se modificó).  
* **Retención de Datos:** Los registros deben conservarse durante un mínimo de 4 años, disponibles para los trabajadores, sus representantes y la Inspección de Trabajo.  
* **Sello de Tiempo Confiable:** La hora de entrada y salida debe ser registrada por el servidor (Supabase), no confiando en la hora local del dispositivo del cliente (navegador/móvil), dado que es fácilmente manipulable.

## **2\. Descripción General y Arquitectura**

El sistema será una Single Page Application (SPA) responsiva (ej. React, Vue o Next.js) conectada directamente a Supabase (PostgreSQL \+ GoTrue Auth \+ PostgREST). Esta arquitectura "Backend-as-a-Service" reduce el tiempo de desarrollo inicial, pero transfiere la responsabilidad de la seguridad a las políticas de seguridad a nivel de fila (RLS) en la base de datos.

### **2.1 Tipos de Usuarios**

* **Empleado (Usuario Base):** Solo puede registrar sus propias entradas, salidas y pausas. Solo puede visualizar su propio historial y reportes.  
* **Mánager/Supervisor:** Visualiza y aprueba reportes/modificaciones de los empleados a su cargo.  
* **Administrador/RRHH:** Acceso global a los datos de la organización, capacidad para generar reportes agregados, dar de alta/baja empleados y auditar modificaciones.

## **3\. Requisitos Funcionales**

* **RF01 \- Autenticación y Autorización (Supabase Auth):** Registro e inicio de sesión seguro (Email/Password, o SSO corporativo vía Google/Microsoft). Gestión de roles mediante JWT *custom claims* o tablas de roles verificadas por políticas RLS.  
* **RF02 \- Registro de Jornada (Fichaje):** Interfaz de un solo clic para "Entrada", "Inicio Pausa", "Fin Pausa" y "Salida".  
* **RF03 \- Cálculo Automático de Tiempos:** El sistema calculará en tiempo real el tiempo activo, deduciendo las pausas. Las horas trabajadas deben computarse en el backend (vía vistas materializadas o funciones RPC en PostgreSQL) para evitar discrepancias por zonas horarias del cliente.  
* **RF04 \- Reportes Visuales:** Generación de dashboards con gráficas de horas semanales/mensuales, horas extra y desviaciones sobre la jornada esperada.  
* **RF05 \- Exportación de Datos:** Capacidad de exportar reportes en formatos estándar (PDF, CSV, Excel) para propósitos de nóminas o inspecciones legales.  
* **RF06 \- Solicitud de Correcciones:** Flujo de trabajo para que el empleado solicite subsanar un olvido de fichaje, pendiente de aprobación por el Administrador, generando una entrada en la tabla de audit\_logs.

## **4\. Requisitos No Funcionales**

* **RNF01 \- Usabilidad (Responsive):** La interfaz web debe ser "mobile-first", asegurando que el botón de fichaje sea accesible y rápido en pantallas pequeñas y táctiles.  
* **RNF02 \- Integridad de Datos (Seguridad):** Implementación estricta de *Row Level Security (RLS)* en PostgreSQL. Ningún empleado debe poder manipular la tabla de registros directamente mediante la API de Supabase, salvo a través de funciones que obliguen a usar la estampa de tiempo del servidor now().  
* **RNF03 \- Disponibilidad offline (Limitación técnica a considerar):** Si la app es estrictamente web sin un Service Worker robusto, las pérdidas de conexión en el momento del fichaje fallarán. Se requiere manejo de estado en caché local para reintentar el envío cuando vuelva la conexión.

## **5\. Análisis Técnico, Riesgos y Costes**

La elección de Supabase y el modelo web presentan ventajas claras, pero también implicaciones a largo plazo que deben ser evaluadas económicamente y operativamente.

### **5.1 Modelo de Datos Recomendado (PostgreSQL)**

Para evitar problemas de concurrencia y cálculos complejos, no se debe usar una única fila por jornada que se actualiza. Es técnicamente superior utilizar un modelo de eventos inmutables de solo inserción (*Event Sourcing*):

Table: time\_events  
\- id (UUID, PK)  
\- user\_id (UUID, FK a auth.users)  
\- event\_type (ENUM: 'clock\_in', 'pause\_start', 'pause\_end', 'clock\_out')  
\- server\_timestamp (TIMESTAMPTZ, Default: now())  
\- client\_location (JSONB, opcional para IP/Geo)

### **5.2 Alternativas de Arquitectura y Backend**

A continuación se comparan opciones objetivas para la capa de backend y base de datos.

| Plataforma | Ventajas y Viabilidad | Riesgos, Límites y Costes Ocultos   |
| :---- | :---- | :---- |
| **Supabase (Elegida)** | SQL relacional completo, ideal para consultas complejas de tiempo y agrupaciones. Auth integrada sólida. Despliegue acelerado. | El plan gratuito/Pro (25$/mes) tiene límites en el número de conexiones simultáneas. Si los empleados fichan todos a la misma hora (ej. 09:00 AM), puede saturar el pool de conexiones de Postgres (PgBouncer es necesario). Las lógicas complejas requieren escribir SQL/PLpgSQL, lo cual requiere conocimiento experto para mantener la seguridad (RLS). |
| **Firebase (Alternativa BaaS)** | Escalabilidad automática para picos de fichajes simultáneos sin bloqueo de conexiones. Soporte nativo para modo offline. | Modelo NoSQL: Agrupar horas por mes, semana o empleado para reportes complejos es costoso en lectura de documentos y poco eficiente. Peor encaje para reportes tabulares y consultas relacionales en comparación con SQL. |
| **Backend a Medida (Node/Python \+ PostgreSQL)** | Control total sobre la lógica de negocio, colas de procesamiento, y libre de *vendor lock-in*. Ideal para integraciones con ERPs corporativos. | Costes de desarrollo inicial significativamente más altos. Requiere gestionar la infraestructura de autenticación (JWT/Sesiones), despliegue de base de datos y servidores de aplicación. |

### **5.3 Riesgos Operativos y Prácticos**

1. **Fichajes Fraudulentos o Geofencing:** Si la aplicación permite fichar desde el móvil en cualquier lugar, los empleados podrían fichar desde casa y llegar tarde. *Mitigación:* Recopilar IP o geolocalización al fichar. *Limitación real:* La geolocalización web (HTML5) falla a menudo en interiores y la solicitud del permiso causa fricción al usuario. Las direcciones IP dinámicas complican validar si están en la oficina.  
2. **Gestión del "Olvido del Fichaje de Salida":** Es el problema práctico número uno en estas aplicaciones. Si un trabajador olvida cerrar el día, el cálculo de horas reportará un turno de 24 horas. *Solución necesaria:* Implementar un cron job o función edge en Supabase que cierre automáticamente turnos huérfanos a medianoche con una etiqueta de "Cierre Forzoso por Sistema", lo que obligará a RRHH a revisarlo al día siguiente.  
3. **Costes de Escalabilidad en Supabase:** Aunque empezar es muy económico, Supabase tarifa bruscamente el ancho de banda y la computación al salir de la capa Pro. Las consultas analíticas de reportes sobre millones de filas (después de varios años de registros históricos) requerirán índices optimizados y elevarán el tamaño del cómputo en la base de datos si no se implementa una estrategia de archivado (Cold Storage) de años anteriores.