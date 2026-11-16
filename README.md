# Ciclo Útil — Ionic + Angular + Supabase

Aplicación web adaptable para registrar objetos dañados, solicitar reparación, enviar presupuestos como técnico y publicar o solicitar donaciones. Ionic/Angular componen la interfaz y Supabase proporciona autenticación, base de datos PostgreSQL y políticas de seguridad.

## Requisitos

- Node.js 22.22.3 o superior dentro de la serie 22, o Node 24.15 o superior (recomendado), npm y Visual Studio Code.
- Cuenta de Supabase. Sin las credenciales configuradas, el formulario permanece visible, pero registro, inicio de sesión y operaciones de datos quedan bloqueados. No se crean cuentas ni registros ficticios.

## Ejecutar la interfaz

1. Abre la carpeta `ciclo-util-app` en Visual Studio Code.
2. En **Terminal → New Terminal**, ejecuta `npm install` (solo la primera vez).
3. Ejecuta `npm start` y abre la dirección local que muestre Angular, normalmente `http://localhost:4200`.
4. Antes de iniciar sesión o registrar usuarios, conecta el proyecto Supabase siguiendo la sección siguiente. El inicio de sesión solo acepta cuentas existentes en Supabase.

## Conectar Supabase (para que los datos sean reales y compartidos)

1. En [supabase.com](https://supabase.com), crea un proyecto y guarda de forma privada la contraseña de base de datos.
2. Abre **SQL Editor → New query**, pega y ejecuta `supabase/migrations/202611150001_initial_schema.sql`.
3. En Supabase, abre **Project Settings → API Keys** (o **Connect**) y copia **Project URL** y la clave **publishable**; en proyectos antiguos puede aparecer como `anon`.
4. Pega esos dos valores en `src/environments/environment.ts` (`supabaseUrl`, `supabaseAnonKey`). La aplicación solo usa la clave pública. **No coloques nunca `service_role` o `secret key` en Angular, en Git ni en Drive.**
5. En **Authentication → URL Configuration**, agrega `http://localhost:4200/**` a **Redirect URLs**. En **Authentication → Sign In / Providers → Email**, activa el proveedor y mantén **Confirm email** habilitado. Así, cada usuario debe abrir el enlace enviado a su buzón real antes de iniciar sesión. El SMTP predeterminado de Supabase solo envía a correos de miembros de tu organización; para confirmar correos de usuarios externos hay que configurar SMTP propio. Consulta la guía oficial antes de hacerlo.
6. Reinicia `npm start`, registra un usuario y revisa **Authentication → Users** y **Table Editor → profiles**. Las políticas RLS del SQL limitan el acceso por cuenta.
7. Para revisar el proyecto en otro equipo, usa un usuario de prueba y comparte el código. No compartas contraseñas, claves secretas ni la cuenta de propietario de Supabase.

La tabla `profiles` crea cada perfil automáticamente. Todos los registros nuevos son `client`; la pantalla pública nunca permite elevar privilegios. Para preparar una cuenta de técnico o administrador en el proyecto de clase, busca el UUID del usuario en **Authentication → Users** y ejecuta en SQL Editor, sustituyendo el UUID:

```sql
update public.profiles
set role = 'technician'
where id = 'UUID-DEL-USUARIO';
-- Para la cuenta administradora, cambia technician por admin.
```

Conviene usar una cuenta de prueba aparte como administrador y restringirla al equipo. La política de base de datos permite que solo un administrador existente cambie roles desde la aplicación; el primer rol administrador se asigna en SQL.

## Estructura

```text
ciclo-util-app/
├── src/app/core/                 # Tipos, cliente Supabase y acceso a datos
├── src/app/home/                 # Interfaz responsive y flujos principales
├── src/environments/             # Configuración de desarrollo/producción
├── supabase/migrations/          # Tablas, relaciones, índices y RLS
├── angular.json                  # Configuración Angular
├── capacitor.config.ts           # Base para empaquetar Android/iOS
└── package.json                  # Ionic, Angular y supabase-js
```

## Avance implementado

- Registro, inicio y cierre de sesión reales con Supabase; correo de formato válido y verificación de propiedad mediante confirmación en el correo.
- Roles cliente, técnico y administrador; rol seguro por defecto `client`.
- CRUD inicial de objetos (crear, consultar y eliminar), solicitudes de reparación, presupuestos, cambios de estado y publicaciones/solicitudes de donación.
- Inicio con indicadores, seguimiento y panel de actividad administrativa.
- Orientación inicial basada en reglas de texto. **No representa IA conectada ni diagnóstico profesional.**
- Esquema Supabase con perfil, objetos, reparaciones, cotizaciones, donaciones, solicitudes de donación, reseñas y notificaciones; políticas RLS e índices.
- Adaptación para escritorio y móvil.

## Pendiente para el siguiente tramo

- Conectar las credenciales del proyecto Supabase del equipo y validar registros con más de una cuenta.
- Subida real de imágenes a Storage; IA real; aceptación formal de presupuestos y coordinación de entrega; reseñas y notificaciones persistidas; verificación del perfil técnico; pruebas de permisos y despliegue.
- La aplicación está en versión de avance académico; no incluye todavía cobros ni chat externo.

## Actividad de equipo sugerida

Si se dividen entre José Emmanuel y Yeuri: Emmanuel puede liderar la interfaz Ionic, autenticación y conexión Supabase; Yeuri puede ejecutar/revisar el SQL, probar roles/RLS y preparar catálogo, ejemplos y evidencias. Ambos revisan el flujo de objetos→solicitudes→presupuestos→seguimiento y comparten la carpeta/repositorio al líder para Drive.
