# Informe de avance para la revisión RA3

## Ciclo Útil · Ionic + Angular + Supabase

**Equipo:** José Emmanuel Pichardo y Yeuri  
**Fecha del informe:** 3 de diciembre de 2026  
**Tipo de entrega:** avance funcional previo a la entrega final  
**Estimación del prototipo en código:** cercana al 90% del alcance académico esencial. Esta estimación no equivale a producto comercial terminado ni a validación de la base remota.

## 1. Resumen del avance

Ciclo Útil es una aplicación web adaptable que permite registrar artículos dañados o reutilizables, solicitar apoyo técnico, comparar presupuestos y coordinar publicaciones de donación. El prototipo usa Ionic y Angular en la interfaz y Supabase para autenticación, base de datos y almacenamiento de imágenes.

El repositorio contiene los flujos base por rol, las migraciones SQL, la guía funcional y la interfaz adaptada a escritorio y teléfono. La compilación Angular fue generada correctamente. Para que las nuevas funciones de técnicos, valoraciones y notificaciones trabajen contra Supabase, falta ejecutar la migración `202612010001_roles_notifications_reviews.sql` y validar las cuentas del equipo.

## 2. Revisión de funcionalidades

| Requerimiento del avance | Estado en el proyecto | Evidencia / observación |
|---|---|---|
| Acceso a la aplicación | Implementado en código | Registro, inicio, cierre, confirmación de correo y recuperación con Supabase Auth. |
| Gestión de acceso | Implementado en código | Los registros nuevos son clientes; las cuentas técnicas se solicitan y un admin las aprueba. Admin se asigna en Supabase. |
| Roles diferenciados | Implementado en código | Cliente, técnico y administrador tienen menú, paneles y acciones distintas. |
| CRUD de objetos | Implementado en código | Crear con foto, consultar, editar y eliminar; se conserva el historial si hay reparaciones asociadas. |
| Solicitud de reparación | Implementado en código | El cliente asocia la solicitud con un objeto propio. |
| Presupuestos técnicos | Implementado en código | Técnico registra monto y detalle; cliente compara y acepta una propuesta. |
| Seguimiento de reparaciones | Implementado en código | El técnico asignado mueve el trabajo por los estados permitidos; cliente consulta el progreso y puede cancelar antes del trabajo. |
| Donaciones | Implementado en código | Publicar con foto, editar, solicitar, aceptar/rechazar y confirmar entrega. |
| Valoraciones | Implementado en código | El cliente puede calificar una reparación completada. |
| Notificaciones | Implementado en código | Avisos persistentes para presupuestos, decisiones, cambios y solicitudes. |
| Panel administrativo | Implementado en código | Métricas, revisión de solicitudes técnicas y supervisión de reparaciones. |
| Protección de información | Preparado en migraciones | RLS y funciones SQL limitan acceso por rol y por participación. Requiere aplicación y verificación remota. |
| Fotografías | Implementado en código | Supabase Storage, JPG/PNG/WebP, máximo 5 MB. Requiere confirmar el bucket/políticas en el proyecto activo. |
| Orientación inicial | Implementada | Muestra recomendaciones informativas a partir de la descripción; no analiza la imagen ni ofrece un diagnóstico profesional. |
| Pruebas con tres cuentas reales | Pendiente | Deben registrarse/confirmarse y usarse cliente, técnico aprobado y administrador en el Supabase del equipo. |
| Despliegue público / app nativa | Pendiente | El avance corre en `localhost`; todavía no hay dominio publicado ni paquete Android/iOS validado. |

## 3. Qué hace cada rol en la demostración

### Cliente

1. Se registra con correo al que tenga acceso y confirma la cuenta.
2. Inicia sesión y registra un objeto con foto, categoría, condición y explicación del problema.
3. Abre la orientación inicial o crea una solicitud para uno de sus objetos.
4. Elige entre presupuestos recibidos y sigue el avance hasta que se complete.
5. Califica la atención técnica y puede publicar o solicitar un objeto en donación.

### Técnico

1. Crea una cuenta como cliente y completa **Mi perfil → ¿Eres técnico?**.
2. Espera a que el administrador apruebe la solicitud.
3. Revisa solicitudes abiertas y presenta un monto y explicación del servicio.
4. Cuando un cliente acepta su propuesta, trabaja en la solicitud asignada y registra los estados hasta completar.

### Administrador

1. Inicia sesión con una cuenta cuyo rol fue asignado directamente en Supabase.
2. Revisa solicitudes de técnicos y aprueba o rechaza cada una.
3. Consulta métricas, reparaciones recientes y notificaciones.

El formulario de registro no permite elegir roles privilegiados. Esto evita que una cuenta se conceda permisos de técnico o administrador sin aprobación.

## 4. Flujo representativo

```text
Cliente registra un objeto con foto
        ↓
Solicita reparación
        ↓
Técnicos aprobados revisan y envían presupuestos
        ↓
Cliente compara y acepta uno
        ↓
El técnico queda asignado y actualiza los estados
        ↓
Cliente recibe avisos, consulta el avance y califica al completar
```

```text
Usuario cliente solicita ser técnico → Admin revisa → Aprueba / rechaza
                                      → Si aprueba, aparece como técnico en la app
```

## 5. Requisitos para demostrarlo

1. En Supabase, ejecutar las migraciones del README en el orden indicado. Si las dos iniciales ya se ejecutaron, ejecutar solamente la nueva migración RA3.
2. Confirmar que la aplicación apunta al proyecto Supabase compartido y que existe el bucket de imágenes.
3. Crear/confirmar cuentas separadas para cliente, técnico solicitante y administrador. No se deben compartir contraseñas.
4. Asignar admin en `profiles` desde SQL Editor, aprobar la solicitud técnica y hacer la demostración del flujo anterior.
5. Iniciar `npm start` en la carpeta `ciclo-util-app` y abrir la dirección local que muestra Angular.
6. Capturar pantallas reales de la aplicación con datos de prueba creados por el equipo. No usar las imágenes de referencia como si fueran pantallas ejecutadas.

## 6. Espacios para evidencias

Pegar debajo de cada título una captura de la aplicación ejecutada. Si una función todavía depende de la migración o no se probó, indicar “pendiente de validar” en vez de presentarla como evidencia real.

### Evidencia 1 — Inicio de sesión y registro

**Captura:** insertar aquí la pantalla de acceso y, si cabe, el formulario de registro.

### Evidencia 2 — Registro de objeto con fotografía

**Captura:** insertar aquí un objeto de prueba guardado, con foto visible.

### Evidencia 3 — Orientación inicial

**Captura:** insertar aquí la orientación abierta. Aclarar que las recomendaciones se basan en el texto y no son un diagnóstico profesional.

### Evidencia 4 — Solicitud de reparación y presupuesto

**Captura:** insertar aquí la solicitud como cliente y el presupuesto enviado como técnico.

### Evidencia 5 — Seguimiento y valoración

**Captura:** insertar aquí el estado del trabajo y la valoración disponible tras completarlo.

### Evidencia 6 — Publicación y solicitud de donación

**Captura:** insertar aquí la publicación con foto, solicitud recibida y estado/entrega.

### Evidencia 7 — Aprobación de técnico y panel administrativo

**Captura:** insertar aquí la solicitud pendiente y la pantalla admin después de aprobar.

### Evidencia 8 — Notificaciones y vista móvil

**Captura:** insertar aquí una notificación y el menú de navegación en tamaño móvil.

## 7. Distribución propuesta de responsabilidades

Esta distribución es una propuesta para organizar la revisión. El equipo debe ajustarla para reflejar quién realizó cada tarea realmente.

| Integrante | Responsabilidades propuestas | Evidencia de colaboración |
|---|---|---|
| José Emmanuel | Integración de la interfaz Ionic/Angular, pantallas cliente, identidad visual, documentación y coordinación de la entrega. | Commits de interfaz/documentación; capturas de la demo cliente. |
| Yeuri | Revisión de esquema y políticas Supabase, creación/aprobación de cuentas de prueba, verificación de los flujos técnico/admin y revisión de RLS. | Commits de backend/SQL si los realizó; capturas de los roles técnico/admin y anotación de errores encontrados. |
| Ambos | Integrar cambios por GitHub, revisar el flujo completo, probar escritorio y móvil y preparar la entrega compartida. | Historial de commits y evidencia conjunta de la demostración. |

No atribuir tareas a un integrante si no las realizó. El líder del equipo debe subir el informe y las evidencias finales a Drive según indicó el profesor.

## 8. Pendiente para la entrega final

- Conectar un proveedor de IA real para texto e imagen mediante una función del servidor, y configurar su secreto sin exponerlo en Angular/GitHub.
- Ejecutar y validar la migración RA3 y las políticas con las tres cuentas.
- Revisar y probar correo de confirmación/recuperación con SMTP de producción.
- Añadir pruebas funcionales y de seguridad, completar validación móvil y accesibilidad.
- Publicar la aplicación o empaquetarla para Android/iOS si se exige en la entrega.
- Definir procesos operativos de contacto, ubicación y entrega entre usuario y técnico. No hay chat, pagos ni mapas integrados.

## Declaración de alcance

La estimación cercana al 90% se refiere al núcleo funcional académico preparado en código y a la compilación local. Para sostener ese porcentaje en una demostración, el equipo debe aplicar la migración, probar los flujos con cuentas reales y adjuntar evidencias propias. La IA real, el despliegue y esas pruebas remotas siguen pendientes; por eso el sistema aún no debe presentarse como servicio de producción.
