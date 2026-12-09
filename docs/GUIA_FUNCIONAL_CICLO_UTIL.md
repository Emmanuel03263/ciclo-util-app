# Guía funcional y requerimientos de Ciclo Útil

**Proyecto académico:** Ionic + Angular + Supabase  
**Propósito:** reparar, reutilizar y compartir objetos para reducir gastos y residuos.  
**Estado de esta guía:** funcionalidades incluidas en el código y requisitos de Supabase que deben aplicarse antes de utilizarlas.

## 1. Descripción del proyecto

Ciclo Útil es una aplicación web responsive que conecta a personas con objetos averiados, técnicos de reparación y personas interesadas en reutilizar o recibir artículos. El sistema registra datos reales de cuentas verificadas por correo y guarda la información de la aplicación en Supabase.

La persona registra un objeto con fotografía y descripción. Puede recibir orientación inicial, pedir reparación y comparar presupuestos de técnicos. También puede ofrecer un objeto para donación y responder las solicitudes de otras personas. La administración revisa los perfiles profesionales y supervisa la actividad.

## 2. Tipos de cuenta y qué ve cada uno

### Cliente

Una persona que se registra por el formulario obtiene el rol `client` automáticamente. No puede escoger técnico ni administrador durante el registro.

Puede:

- Consultar un resumen de sus objetos y actividad.
- Registrar objetos dañados con foto, nombre, categoría, condición y explicación del problema; editar los datos y eliminar el artículo.
- Consultar recomendaciones iniciales basadas en las palabras de la descripción y continuar a una solicitud técnica.
- Ver los perfiles técnicos aprobados, sus especialidades, zona de servicio y calificación media.
- Iniciar un chat privado con un técnico aprobado desde su tarjeta de perfil, enviar preguntas y revisar las respuestas.
- Enviar una solicitud de reparación asociada a uno de sus objetos.
- Ver y comparar presupuestos, aceptar uno, seguir los estados y calificar una reparación completada.
- Publicar un objeto para compartir, solicitar una publicación ajena y ver la respuesta del propietario.
- Revisar notificaciones y cerrar sesión.

No puede leer los datos privados de otros clientes, cambiar su rol, modificar el estado de una reparación asignada a un técnico ni calificar un trabajo que no esté completado.

### Técnico

El usuario empieza como cliente y desde **Mi perfil → ¿Eres técnico?** envía experiencia, especialidades, teléfono y zona de servicio. La cuenta conserva sus permisos de cliente hasta que administración revise y apruebe la solicitud. Al aprobar, la misma cuenta cambia a `technician`.

Puede:

- Ver solicitudes abiertas aptas para revisión y la foto/detalles del objeto solicitado.
- Presentar un presupuesto con precio y descripción del trabajo/piezas.
- Ver los trabajos que un cliente le asignó al aceptar su presupuesto.
- Abrir la bandeja de chats, responder mensajes de clientes y recibir notificaciones de mensajes nuevos.
- Actualizar el flujo de trabajo: `aprobada → en reparación → lista para entrega → completada`.
- Recibir avisos y aparecer en el directorio con información profesional y calificación agregada.

No ve el inventario privado de clientes sin una solicitud vinculada, no puede aprobarse a sí mismo, aceptar presupuestos por el cliente ni actualizar trabajos asignados a otro técnico.

### Administrador

El rol `admin` no se habilita desde el registro normal. El propietario del proyecto debe asignar la primera cuenta administradora desde SQL Editor, después de crearla y confirmar su correo. Esa cuenta ve la opción **Administración**.

Puede:

- Consultar métricas generales y solicitudes recientes.
- Leer solicitudes para ser técnico, revisar perfil, zona y especialidades, y aprobar o rechazar.
- Supervisar solicitudes de reparación y cambiar su estado si hace falta corregir una operación.
- Ver la actividad necesaria para moderar el sistema.

La administración no debe compartir su contraseña. El código y las políticas de Supabase permiten control de la aplicación; el acceso del equipo al Dashboard de Supabase se administra por separado en la organización de Supabase.

## 3. Pantallas y formularios

| N.º | Pantalla | Usuario | Contenido y campos |
|---:|---|---|---|
| 1 | Iniciar sesión | Público | Correo real y contraseña. Validación del formato del correo. Enlace para recuperar contraseña y acceso al registro. |
| 2 | Crear cuenta | Público | Nombre completo, correo real y contraseña de mínimo 8 caracteres. Supabase envía confirmación de correo cuando está habilitada. El rol inicial siempre es cliente. |
| 3 | Inicio / panel | Todos | Resumen adaptado al rol. Cliente: conteos y accesos rápidos. Técnico: solicitudes abiertas, trabajos asignados y calificación. Admin: actividad y solicitudes técnicas pendientes. |
| 4 | Mis objetos | Cliente | Foto JPG/PNG/WebP de hasta 5 MB, nombre, categoría, descripción del daño y condición. Edición de esos datos y opción de cambiar foto. |
| 5 | Orientación inicial | Cliente | Modal con sugerencias basadas en palabras de la descripción. La foto solo se muestra como referencia; no se analiza ni se envía a un servicio de IA. Advierte que no sustituye una evaluación profesional. |
| 6 | Técnicos / solicitudes abiertas | Cliente / técnico | Cliente: perfiles aprobados y formulario para elegir objeto y explicar lo que necesita. Técnico: solicitudes con foto/detalles y selección de una para preparar presupuesto. |
| 7 | Presupuestos | Cliente / técnico | Técnico: monto positivo en RD$ y descripción del servicio. Cliente: compara las propuestas y acepta una. Al aceptar, el técnico elegido queda asignado y las otras ofertas se cierran. |
| 8 | Reparaciones / trabajos | Cliente / técnico | Cliente: estado y presupuestos, avance y valoración de 1 a 5 al completar. Técnico: sólo sus trabajos aceptados y controles de transición válidos. |
| 9 | Donaciones | Cliente | Publicar y editar con foto, título, categoría, descripción y condición. Ver publicaciones, solicitar una, aceptar/rechazar solicitudes recibidas y confirmar entrega. |
| 10 | Mi perfil | Todos | Nombre, correo, rol y estado de conexión. Cliente: solicitud para ser técnico, especialidades múltiples, experiencia, teléfono y zona. |
| 11 | Notificaciones | Todos | Avisos persistentes para presupuesto recibido, cambios de reparación, solicitudes de donación y decisiones administrativas. Permite marcarlos como leídos. |
| 12 | Administración | Admin | Métricas, revisión de solicitudes para ser técnico y vista de reparaciones recientes. |
| 13 | Chats | Cliente / técnico | Cliente: inicia conversación desde el perfil de un técnico aprobado. Técnico: abre su bandeja y responde. Mensajes de texto de hasta 2,000 caracteres, sincronizados en tiempo real y visibles únicamente para los participantes. |
| 14 | Chat de donación | Donante / solicitante | Al aceptar una solicitud se abre una conversación privada para coordinar lugar, fecha y entrega. Ambos pueden reabrirla desde Chats, incluso después de confirmar la entrega. |

Las pantallas están presentadas dentro de una interfaz única que adapta su menú al rol. En móvil utiliza navegación inferior; en escritorio, menú lateral.

## 4. Flujo de navegación

```text
PÚBLICO
Registro → Confirmación de correo → Iniciar sesión
                                  └→ Recuperar contraseña → Iniciar sesión

CLIENTE
Inicio → Mis objetos → Registrar / editar objeto → Ver orientación
                                             └→ Técnicos → Solicitud de reparación
                                                             ↓
                                           Reparaciones → Comparar presupuestos
                                                             ↓ aceptar uno
                                   Técnico asignado → Estados → Completada → Valorar

Técnicos aprobados → Abrir chat → Preguntas y respuestas privadas

Inicio → Donaciones → Publicar objeto
                    └→ Solicitar publicación ajena → Respuesta del propietario
                                                    → Aceptada → Chat para coordinar lugar y hora → Entrega confirmada

TÉCNICO
Mi perfil → Solicitar rol → (espera de revisión)
                               ↓ aprobada
Panel técnico → Solicitudes abiertas → Enviar presupuesto
                                      ← cliente elige presupuesto
Trabajos asignados → En reparación → Lista para entrega → Completada
Chats → Seleccionar conversación → Responder al cliente

ADMINISTRADOR
Inicio → Administración → Revisar solicitud técnica → Aprobar / rechazar
                        └→ Supervisar reparaciones

CLIENTE Y TÉCNICO → Chats / Notificaciones / Mi perfil / Cerrar sesión
```

## 5. Estados principales

### Reparación

`solicitada → en revisión → presupuestada → aprobada → en reparación → lista para entrega → completada`

- El técnico publica presupuestos; la aplicación cambia automáticamente la solicitud a `presupuestada`.
- El cliente escoge una propuesta. Una función SQL acepta una sola oferta, rechaza las restantes y asigna el técnico en la misma transacción.
- El técnico asignado cambia los estados del trabajo. El cliente puede cancelar una solicitud antes de que empiece el trabajo.
- Supabase bloquea borrar un objeto que ya tenga solicitudes asociadas para conservar el historial.
- Administración puede corregir estados desde su función de supervisor.

### Donación

`disponible → solicitada → entregada`

- Los interesados crean solicitudes individuales.
- El propietario acepta o rechaza cada solicitud. Si acepta, la publicación pasa a `solicitada` y ya no se ofrecen nuevos pedidos.
- Después de coordinar la entrega, el propietario confirma `entregada`. El interesado recibe una notificación.
- Se puede editar o eliminar una publicación propia; Supabase conserva la auditoría y bloquea borrar publicaciones que ya tienen solicitudes.

### Solicitud de técnico

`pendiente → aprobada` o `pendiente → rechazada`

- Sólo administración puede decidir.
- Aprobada: se cambia el rol del perfil, aparece en el directorio público controlado y se habilitan funciones técnicas.
- Rechazada: la persona recibe una notificación y puede corregir los datos y reenviar la solicitud.

## 6. Orientación inicial sin IA

La pantalla genera sugerencias locales al comparar palabras de la descripción del objeto con patrones comunes (carga o encendido, daño de pantalla, ruido o vibración). No inspecciona la foto ni envía información a terceros. Es una guía general, no un diagnóstico. Si la descripción no coincide con un patrón, recomienda revisión técnica.

## 7. Datos y servicios

| Tabla / servicio | Información principal |
|---|---|
| `profiles` | Usuario de Auth, nombre, correo, rol, teléfono y avatar. |
| `objects` | Dueño, artículo, categoría, descripción, condición y enlace de foto. |
| `repair_requests` | Artículo, dueño, técnico asignado, detalle, estado y fechas. |
| `quotes` | Solicitud, técnico, monto, explicación y estado de la oferta. |
| `technician_applications` | Experiencia, especialidades, área, teléfono y decisión administrativa. |
| `donations` | Dueño, publicación, categoría, condición, foto y disponibilidad. |
| `donation_requests` | Publicación, persona interesada, respuesta y entrega. |
| `reviews` | Solicitud completada, calificación de 1 a 5 y comentario opcional. |
| `notifications` | Aviso por cuenta, fecha de lectura y fecha de creación. |
| Supabase Storage | Fotografías JPG/PNG/WebP, límite de 5 MB por archivo. |

La app usa autenticación Supabase con correo y contraseña. PostgreSQL aplica RLS para limitar registros. La clave publishable puede estar en el cliente siempre que RLS esté activado; claves `service_role` o secretas no se exponen.

## 8. Seguridad y controles

- Las cuentas nuevas reciben `client` desde un trigger de base de datos.
- La pantalla pública no contiene un selector de roles privilegiados.
- La solicitud técnica se envía mediante función SQL, no mediante edición directa del rol.
- Sólo admin puede aprobar y cambiar roles.
- Aceptar presupuesto, actualizar estado de reparación y leer notificaciones propias se hace por RPC con autorización del servidor.
- RLS controla el acceso aun cuando alguien evite la interfaz y llame a la API directamente.
- La confirmación de correo y recuperación dependen de la configuración Auth/SMTP del proyecto Supabase.
- La antigua integración de OpenAI se retiró de la interfaz. El backend remoto se limpia con la migración y comandos del README.

## 9. Instalación y puesta en marcha

1. En un proyecto nuevo, ejecutar en SQL Editor las cinco migraciones enumeradas en el `README.md`, en orden. Si ya ejecutaste la cuarta, ejecuta ahora solo la quinta migración de limpieza.
2. Confirmar que el bucket `ciclo-util-images` existe y que las políticas de Storage quedaron creadas.
3. Verificar `supabaseUrl` y `supabaseAnonKey`/publishable key en `src/environments/environment.ts`; no publicar una clave secreta.
4. En **Authentication → URL Configuration**, autorizar `http://localhost:4200` y el dominio final.
5. Mantener la confirmación de email habilitada; configurar SMTP para enviar a usuarios fuera de la organización de prueba.
6. Crear cuenta admin en la aplicación y confirmar el correo. Buscar el UUID en Authentication → Users y ejecutar:

```sql
update public.profiles
set role = 'admin'
where id = 'UUID-DE-LA-CUENTA-ADMIN';
```

7. Cerrar sesión e iniciar de nuevo para que Angular cargue el rol correcto.
8. Crear una cuenta de cliente; registrar objeto, pedir reparación y publicar donación.
9. Con otra cuenta, enviar solicitud como técnico desde Mi perfil. Con la cuenta admin, aprobarla.
10. Iniciar como técnico, enviar presupuesto; volver al cliente para aceptarlo y probar los estados, avisos, entrega y valoración.
11. Confirma que **Orientación inicial** muestra recomendaciones según la descripción y no presenta botones ni avisos de análisis con IA.

## 10. Requisitos cubiertos y alcance que falta

El código cubre los flujos académicos esenciales: autenticación real, roles diferenciados, objetos con fotos, solicitud y cotización de reparación, seguimiento, donaciones con imagen y solicitud, aprobación profesional, notificaciones, valoraciones, administración básica y orientación inicial basada en la descripción.

Para declarar el 100% o presentarlo como producto de empresa todavía hace falta:

1. **Limpieza de IA en Supabase:** completada. La función remota y el secreto `OPENAI_API_KEY` se retiraron y la migración de limpieza se aplicó. La app no necesita la integración para mostrar sugerencias de texto.
2. **Verificación final de producción:** confirmar correo saliente, orígenes de producción y políticas/funciones con cliente, técnico y administrador. La compilación Angular no verifica servicios remotos.
3. **Pruebas funcionales y de seguridad:** validar registro/verificación/restablecimiento, RLS, carga de fotos, ofertas concurrentes, cambios de estado, donaciones, móvil y accesibilidad. No se deben cargar contraseñas reales en evidencias.
4. **Correo de producción:** SMTP con dominio, plantillas de confirmación, recuperación y configuración del sitio.
5. **Despliegue y app nativa:** dominio HTTPS, variables por ambiente, configuración de producción y validación Android/iOS con Capacitor si el profesor pide instalable móvil.
6. **Operación de intercambio:** definir cómo cliente y técnico coordinan dirección, disponibilidad, transporte, garantías y constancia de entrega. No hay pago, chat en tiempo real ni mapa implementado.
7. **Pulido de administración:** panel de moderación con filtros, búsqueda, exportación/reportes y registro de auditoría.
8. **Datos profesionales existentes:** cualquier cuenta técnica que se haya elevado manualmente antes de este flujo necesita enviar su solicitud de perfil para aparecer correctamente en el directorio.

La aplicación no debe describirse como lista para una empresa de alto prestigio hasta cerrar esas verificaciones de seguridad, privacidad, soporte, operación y despliegue. Este proyecto es un avance académico, no un servicio comercial certificado.
