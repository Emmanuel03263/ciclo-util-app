# Ciclo Útil

Aplicación web responsive desarrollada con Ionic + Angular y Supabase. Permite registrar objetos con fotografías, recibir recomendaciones iniciales según la descripción, solicitar reparación, comparar presupuestos, conversar en privado con técnicos aprobados, coordinar donaciones y reutilización, y administrar el acceso de técnicos.

## Requisitos

- Node.js `22.22.3+` en la serie 22 o `24.15+`.
- npm y Visual Studio Code.
- Un proyecto Supabase configurado con Auth, PostgreSQL y Storage.

## Ejecutar

```powershell
cd "C:\Users\ENMANUEL\Desktop\CICLO UTIL\ciclo-util-app"
npm ci
npm start
```

Abre `http://localhost:4200`. La aplicación no inventa usuarios ni guarda datos de demostración: hay que conectar Supabase en `src/environments/environment.ts` antes de registrar o iniciar sesión.

## Preparar Supabase

Ejecuta en **Supabase → SQL Editor** las migraciones en orden:

1. `supabase/migrations/202611150001_initial_schema.sql`
2. `supabase/migrations/202611160001_photos_and_repair_policies.sql`
3. `supabase/migrations/202612010001_roles_notifications_reviews.sql`
4. `supabase/migrations/202612050001_ai_orientation_quota.sql`
5. `supabase/migrations/202612070001_remove_ai_orientation.sql`
6. `supabase/migrations/202612080001_allow_technician_reopen_repair.sql`
7. `supabase/migrations/202612080002_private_technician_chat.sql`
8. `supabase/migrations/202612090001_donation_exchange_chat.sql`

Configura la URL del proyecto y su clave **publishable** en `src/environments/environment.ts`. Nunca pongas `service_role`, claves secretas ni la contraseña de base de datos en Angular o GitHub. En Authentication configura el proveedor Email, confirmación de correo y las URL de redirección local y de producción. Para correos a usuarios externos, configura SMTP propio.

La tercera migración agrega aprobación de técnicos, control de transiciones de reparación, aceptación atómica de presupuestos, notificaciones y métricas de valoración. La cuarta fue parte del análisis con IA que se retiró. La quinta elimina su contador de cuota.
La sexta permite que el técnico reabra una reparación marcada como `lista para entrega` o `completada`, devolviéndola a `en reparación` para corregir el trabajo; el resto de las transiciones sigue restringido.
La séptima agrega conversaciones privadas entre clientes y técnicos aprobados, mensajes en tiempo real, notificaciones de mensajes y políticas RLS para que solo los dos participantes puedan leer y responder.
La octava amplía el chat para donaciones aceptadas: donante y solicitante pueden coordinar el intercambio desde su solicitud y seguir conversando después de confirmar la entrega.

## Roles

- **Cliente:** registra y edita sus objetos, consulta orientación inicial, conversa con técnicos aprobados, solicita reparación, compara presupuestos, sigue estados, publica o solicita donaciones y valora reparaciones completadas.
- **Técnico:** solicita acceso desde su perfil. Tras aprobación administrativa ve solicitudes abiertas, conversa con clientes, envía presupuestos y actualiza el progreso de trabajos que le asignaron.
- **Administrador:** revisa y aprueba/rechaza perfiles técnicos, consulta métricas y supervisa reparaciones. El rol de administrador se asigna directamente en Supabase; nunca se ofrece en el formulario público.

Las políticas de Row Level Security (RLS) en Postgres son el control real de acceso. Ocultar una pantalla en la interfaz no reemplaza esos permisos.

## Navegación principal

```text
Registro / inicio de sesión
├─ Cliente: Inicio → Mis objetos → Orientación → Técnicos → Reparaciones
│                              └→ Donaciones → Solicitar / aceptar → Chat para coordinar → Entrega
├─ Técnico: Perfil → Solicitar aprobación → Panel técnico → Solicitudes abiertas
│                                                   └→ Presupuesto → Trabajo asignado → Entrega
└─ Administrador: Resumen → Administración → Aprobar técnico / supervisar actividad

Los tres roles → Notificaciones → Mi perfil → Cerrar sesión
```

Consulta `docs/GUIA_FUNCIONAL_CICLO_UTIL.md` para pantallas, reglas, estados, configuración de cuentas y alcance pendiente.

## Orientación inicial

La aplicación muestra sugerencias informativas según palabras de la descripción (por ejemplo, problemas de carga, pantalla, ruido o vibración). El análisis se realiza localmente en la app: no usa IA, no envía la foto a un proveedor externo y no tiene costo por solicitud. La foto se muestra como referencia, pero no se analiza. Las sugerencias no son un diagnóstico profesional.

La migración `202612070001_remove_ai_orientation.sql` limpia la tabla y función SQL de cuota creadas para la antigua integración. En el proyecto Supabase del equipo también se retiraron la función remota `object-orientation` y el secreto `OPENAI_API_KEY`.

## Estructura

```text
src/app/core/                 Modelos, servicio de datos y cliente Supabase
src/app/home/                 Interfaz responsive y vistas por rol
src/environments/             Configuración pública de conexión
supabase/migrations/          Esquema, almacenamiento, RLS y funciones SQL
supabase/functions/           Funciones backend opcionales de Supabase
docs/                         Guía funcional y alcance
```

## Comprobación local

`npm run build` compila la aplicación Angular. La compilación no confirma que las migraciones remotas estén aplicadas, que el SMTP envíe correo ni que los permisos se comporten correctamente en el proyecto Supabase; esas verificaciones requieren probar cuentas reales de cada rol.
