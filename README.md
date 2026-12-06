# Ciclo Útil

Aplicación web responsive desarrollada con Ionic + Angular y Supabase. Permite registrar objetos con fotografías, pedir orientación inicial, solicitar reparación, comparar presupuestos, coordinar donaciones y reutilización, y administrar el acceso de técnicos.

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

Configura la URL del proyecto y su clave **publishable** en `src/environments/environment.ts`. Nunca pongas `service_role`, claves secretas ni la contraseña de base de datos en Angular o GitHub. En Authentication configura el proveedor Email, confirmación de correo y las URL de redirección local y de producción. Para correos a usuarios externos, configura SMTP propio.

La tercera migración agrega aprobación de técnicos, control de transiciones de reparación, aceptación atómica de presupuestos, notificaciones y métricas de valoración. La cuarta limita a cinco por día las solicitudes de orientación con IA de cada usuario.

## Roles

- **Cliente:** registra y edita sus objetos, consulta orientación inicial, solicita reparación, compara presupuestos, sigue estados, publica o solicita donaciones y valora reparaciones completadas.
- **Técnico:** solicita acceso desde su perfil. Tras aprobación administrativa ve solicitudes abiertas, envía presupuestos y actualiza el progreso de trabajos que le asignaron.
- **Administrador:** revisa y aprueba/rechaza perfiles técnicos, consulta métricas y supervisa reparaciones. El rol de administrador se asigna directamente en Supabase; nunca se ofrece en el formulario público.

Las políticas de Row Level Security (RLS) en Postgres son el control real de acceso. Ocultar una pantalla en la interfaz no reemplaza esos permisos.

## Navegación principal

```text
Registro / inicio de sesión
├─ Cliente: Inicio → Mis objetos → Orientación → Técnicos → Reparaciones
│                              └→ Donaciones → Solicitar / aceptar → Entrega
├─ Técnico: Perfil → Solicitar aprobación → Panel técnico → Solicitudes abiertas
│                                                   └→ Presupuesto → Trabajo asignado → Entrega
└─ Administrador: Resumen → Administración → Aprobar técnico / supervisar actividad

Los tres roles → Notificaciones → Mi perfil → Cerrar sesión
```

Consulta `docs/GUIA_FUNCIONAL_CICLO_UTIL.md` para pantallas, reglas, estados, configuración de cuentas y alcance pendiente.

## Orientación real con IA (texto + foto)

El análisis se ejecuta en `supabase/functions/object-orientation`, no desde Angular. La función valida la sesión, confirma que el objeto pertenece al usuario, exige una foto guardada en el bucket del proyecto y aplica un límite de cinco solicitudes por usuario al día. Envía a OpenAI la imagen y una descripción acotada; devuelve resumen, causas posibles, pasos seguros y recomendación de reparación/reutilización. Es orientación automática, no diagnóstico profesional.

Para activarla:

1. Ejecuta la cuarta migración en **Supabase → SQL Editor**.
2. En **Supabase → Edge Functions → Secrets**, agrega `OPENAI_API_KEY` con una clave API propia. Opcionalmente agrega `OPENAI_VISION_MODEL` (por defecto `gpt-4.1-mini`) y `APP_ORIGINS` con los orígenes de la aplicación separados por comas. En desarrollo se permiten por defecto `http://localhost:4200` y `http://127.0.0.1:4200`.
3. Desde la raíz instala Supabase CLI en este proyecto con `npm install --save-dev supabase`; luego ejecuta `npx supabase login`, `npx supabase link --project-ref lxlhendwplazjolnlpoy` y `npx supabase functions deploy object-orientation`.
4. Inicia sesión, registra un objeto con foto y descripción, abre **Orientación**, acepta el aviso de envío a OpenAI y pulsa **Analizar con IA**.

La clave API debe guardarse sólo como secreto de la función, nunca en Angular, `environment.ts`, GitHub, chat ni un comando de terminal. ChatGPT y API Platform tienen facturación separada; la cuenta API necesita su propia clave y crédito/facturación. La aplicación invoca la función con la sesión de Supabase del usuario.

## Estructura

```text
src/app/core/                 Modelos, servicio de datos y cliente Supabase
src/app/home/                 Interfaz responsive y vistas por rol
src/environments/             Configuración pública de conexión
supabase/migrations/          Esquema, almacenamiento, RLS y funciones SQL
supabase/functions/           Lógica segura de orientación con IA
docs/                         Guía funcional y alcance
```

## Comprobación local

`npm run build` compila la aplicación Angular. La compilación no confirma que las migraciones remotas estén aplicadas, que el SMTP envíe correo ni que los permisos se comporten correctamente en el proyecto Supabase; esas verificaciones requieren probar cuentas reales de cada rol.
