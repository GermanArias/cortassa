# Cortassa · Guía de implementación para el Chat Front

## Encargo

Desarrollá la interfaz de una lista de tareas personal con flujo Kanban en el proyecto Next.js existente. Integrala con la API real y probala con los dos usuarios. La aplicación está destinada a Vercel y guarda las tareas exclusivamente en la memoria del proceso del servidor.

El usuario quiere consultas breves antes de avanzar ante dudas o propuestas. Respetá las reglas confirmadas de este documento. La presentación visual y la interacción todavía están abiertas. Antes de implementar, consultá en un solo mensaje las decisiones pendientes que afecten el alcance. No cambies el contrato ni agregues persistencia.

### Decisiones pendientes para consultar

- ¿Qué estilo visual, colores y nombre visible preferís? ¿Tenés una referencia?
- ¿Te sirve un tablero de tres columnas en escritorio y secciones apiladas en móvil? ¿Querés también arrastrar tarjetas o alcanza con botones?
- ¿Aceptás que haya que iniciar sesión al recargar si el JWT se conserva solo en memoria?
- ¿Querés confirmación antes de eliminar y un aviso visible sobre la memoria temporal?

El recorrido y la organización de componentes que siguen son propuestas de interfaz. Los estados, campos, permisos y códigos HTTP describen el backend implementado.

## Punto de partida

- Next.js 16.5.2 con App Router, React 19.3.1, TypeScript estricto, Zod 4 y alias `@/*` hacia `src/*`.
- El proyecto ya tiene rutas bajo `src/app/api`. Faltan el layout raíz, las páginas y los estilos. No inicialices otro proyecto. No hay librería visual ni de arrastre instalada.
- [Contrato TypeScript](src/Contract/index.ts) · [Validadores](src/Validation/index.ts) · [Reglas de tareas](src/Services/tasks.ts) · [Autenticación](src/Services/auth.ts) · [Respuestas HTTP](src/Endpoints/http.ts).
- [OpenAPI exportable](public/openapi.json) · [Swagger local](http://localhost:3000/api/docs) · [Configuración local](README.md) · [Pruebas HTTP](tests/api.test.mjs).
- La API y la interfaz comparten origen. Usá rutas relativas. No fijes localhost en el código ni expongas variables privadas al navegador.

## Contrato de datos confirmado

```ts
import { states, priorities, type Task, type TaskPage } from "@/Contract"
import type { z } from "zod"
import type { create, change, credentials } from "@/Validation"

type LoginInput = z.infer<typeof credentials>
type CreateInput = z.input<typeof create>
type ChangeInput = z.infer<typeof change>
type LoginResponse = { token: string }
type ApiFailure = { error: string }
```

Para validar formularios en ejecución, importá los esquemas como valores y aplicá `safeParse`. Usá `change` para validar el PATCH y `z.input` para permitir que el POST omita la prioridad. Evitá importar Services, RepositoryInMemory y Endpoints en componentes cliente.

| Campo de Task | Tipo y reglas |
| --- | --- |
| id | Entero positivo autoincremental, asignado por el servidor. Puede haber saltos entre tareas del mismo usuario. |
| title | String obligatorio al crear y editable mientras la tarea esté abierta. Entre 5 y 100 caracteres después de trim(). Solo espacios es inválido. |
| status | Exactamente `Pendiente`, `En proceso` o `Completada`. Respetar mayúsculas y espacios. |
| createdAt | String ISO 8601 UTC de solo lectura. |
| priority | Baja, Media (predeterminada) o Alta. |
| comment | String opcional al completar y editable una vez completada. Hasta 100 caracteres después de trim(). Si queda vacío, la propiedad se omite. |

No hay campos de posición manual, usuario o descripción en la respuesta. La API infiere el propietario del JWT. No envíes objetos Task completos como cuerpo de una mutación. Zod rechaza las propiedades adicionales y los valores null.

### Acciones disponibles por estado

| Estado actual | Acción de avance propuesta | Cuerpo exacto del PATCH | Otras acciones |
| --- | --- | --- | --- |
| Pendiente | Iniciar | `{"status":"En proceso"}` | Editar título y prioridad o eliminar |
| En proceso | Completar | `{"status":"Completada","comment":"Revisado"}` o `{"status":"Completada"}` | Editar título y prioridad o eliminar |
| Completada | Ninguna | `{"comment":"Revisado"}` | Agregar, editar o quitar comentario y eliminar la tarea |

No se permite saltar pasos, retroceder, reenviar el mismo estado ni reabrir. Si se aprueba arrastrar tarjetas, habilitá únicamente la columna siguiente y conservá botones equivalentes para teclado y pantallas táctiles. Soltar en Completada debe permitir ingresar el comentario antes de enviar la solicitud. Cancelar deja la tarea en En proceso.

## Fecha, prioridad y filtros del servidor

Cada tarea incluye `createdAt` en UTC ISO 8601, asignada por el servidor e inmutable, y `priority` con uno de los valores `Baja`, `Media` o `Alta`. POST acepta `{"title":"Comprar café","priority":"Alta"}`. Omitir la prioridad asigna Media.

En Pendiente o En proceso, PATCH permite editar el título (5 a 100 caracteres tras trim), la prioridad o ambos. Por ejemplo, `{"title":"Revisar informe"}` o `{"title":"Revisar informe","priority":"Alta","status":"En proceso"}` desde Pendiente. Omití status si no hay avance. Al pasar a Completada se puede incluir comment. Si falla un campo o la transición, no se aplica ningún cambio.

Una vez completada, PATCH acepta exclusivamente `{"comment":"Revisado"}` sin status ni otros campos. Se recortan los espacios exteriores y se admiten hasta 100 caracteres. Enviá `{"comment":""}` para quitarlo. La respuesta 200 omite comment si queda vacío. Un comentario aislado en tareas abiertas o mezclarlo con otros campos en una tarea ya completada devuelve 400. DELETE sigue disponible en los tres estados.

| Parámetro de GET /api/tasks | Regla |
| --- | --- |
| status | Repetible. Pendiente, En proceso o Completada. |
| priority | Repetible. Baja, Media o Alta. |
| title | Repetible. Subcadena literal de 1 a 100 caracteres tras trim, sin distinguir mayúsculas ni tildes. No usa comodines. |
| page | Entero positivo desde 1. Predeterminado 1. |
| pageSize | Entero de 1 a 100. Predeterminado 10. |
| sortBy | Un valor, createdAt (predeterminado) o priority. |
| order | Un valor, asc (predeterminado) o desc. |

Usá **OR** entre valores del mismo campo y **AND** entre campos. Omití filtros sin selección. Repetí el nombre del parámetro para cada valor, sin comas. Un parámetro desconocido, un valor inválido o repetir page, pageSize, sortBy u order devuelve 400. Sin coincidencias se obtiene 200 con `items: []` y ambos totales en cero.

```http
GET /api/tasks?status=Pendiente&status=En%20proceso&priority=Alta&priority=Media&title=cafe&sortBy=priority&order=desc
Authorization: Bearer <JWT>
```

La consulta incluye “Comprar CAFÉ” si está pendiente o en proceso y tiene prioridad alta o media. Muestra Alta antes de Media. El orden ascendente va de Baja a Alta o de más antigua a más reciente. Para empates de prioridad se usa fecha y luego ID, en la misma dirección.

### Paginación independiente por columna

**Cambio de contrato en la versión 2.0.0 de la API.** GET /api/tasks siempre devuelve un objeto `TaskPage` con `items` y `pagination`, incluso sin parámetros. Los clientes que recorrían la respuesta directamente deben recorrer `items`. El servidor limita los datos al usuario autenticado, aplica los filtros, ordena y finalmente recorta la página.

Para Kanban enviá una consulta por estado visible. Este ejemplo muestra Pendiente en la segunda página y las otras columnas en la primera.

```http
GET /api/tasks?status=Pendiente&page=2&pageSize=10
GET /api/tasks?status=En%20proceso&page=1&pageSize=10
GET /api/tasks?status=Completada&page=1&pageSize=10
```

Cada consulta requiere el mismo Bearer de la sesión. Repetir status en una única URL sigue siendo válido para una lista combinada y produce una única paginación compartida.

Cada respuesta informa la página solicitada, el tamaño y los totales de esa consulta. `totalPages` es `totalItems / pageSize` redondeado hacia arriba. `hasNextPage` indica que page es menor que totalPages. `hasPreviousPage` indica que page es mayor que 1. Una página posterior a la última devuelve 200, conserva los totales y devuelve `items: []`. No se ajusta automáticamente la página solicitada.

### Controles para el tablero

- Mostrar fecha local con `Intl.DateTimeFormat("es-AR", {dateStyle:"medium", timeStyle:"short"})` y conservar el ISO original en el atributo dateTime de time. No enviar createdAt al servidor.
- Mostrar la prioridad como texto en cada tarjeta. Ofrecer selector al crear y editar solo mientras esté abierta. No reenviar status para editar únicamente la prioridad.
- Incorporar búsqueda, selección múltiple por estado y prioridad, campo de orden, dirección y acción Limpiar filtros. Tras una pausa breve al escribir, pedir la lista filtrada al backend. Cancelar consultas anteriores y descartar respuestas fuera de orden.
- Si no hay estados seleccionados, mostrar los tres. Si se eligen varios, solicitar cada uno por separado con los mismos filtros de título y prioridad. Mantener por columna la página actual, carga, error y cancelación de solicitudes. Cambiar de página solo debe recargar esa columna.
- Mostrar pagination.totalItems como contador y usar hasPreviousPage y hasNextPage para los botones. Si totalItems es cero, ocultar el paginador y distinguir una columna vacía de una búsqueda sin coincidencias.
- Reiniciar en página 1 al cambiar filtros, orden o tamaño. Tras crear, actualizar Pendiente. Al avanzar, refrescar origen y destino. Al editar título, prioridad o comentario, o al eliminar, refrescar la columna afectada. Respetar los filtros y el orden. Una tarea recién creada puede quedar en otra página.
- Si tras una eliminación o un avance la página supera totalPages, pedir la última válida si existe. Si no quedan tareas, restablecer la página a 1 sin repetir consultas en bucle.

```ts
function tasksUrl(status: Task["status"], priority: Task["priority"][],
  title: string, sortBy: "createdAt" | "priority", order: "asc" | "desc", page = 1, pageSize = 10) {
  const params = new URLSearchParams({ status, sortBy, order, page: String(page), pageSize: String(pageSize) })
  for (const value of priority) params.append("priority", value)
  if (title.trim()) params.set("title", title.trim())
  return "/api/tasks?" + params.toString()
}
```

## Integración HTTP

Para POST y PATCH usá `Content-Type: application/json` y `JSON.stringify`. El límite del cuerpo es 4096 bytes. Todas las rutas de tareas requieren `Authorization: Bearer <token>`. Las respuestas de la API de negocio llevan `Cache-Control: private, no-store`.

| Método y ruta | Cuerpo | Éxito | Errores previstos |
| --- | --- | --- | --- |
| POST /api/auth/login | username y password | 200 con token | 400, 401 |
| GET /api/tasks | Ninguno | 200 con TaskPage | 400, 401 |
| POST /api/tasks | title y priority opcional | 201 con Task | 400, 401 |
| PATCH /api/tasks/{id} | En abiertas, title, priority o avance válido con comment opcional al completar. En completadas, solo comment | 200 con Task actualizada | 400, 401, 403, 404 |
| DELETE /api/tasks/{id} | Ninguno | 204 sin cuerpo | 400, 401, 403, 404 |

Reemplazá `{id}` por el entero recibido, sin ceros iniciales. Cualquier ruta puede fallar con 500. No hay GET individual, registro, renovación del token ni endpoint de logout.

### Ejemplo completo de una sesión

Los ejemplos usan el ID ilustrativo 7. Sustituilo por el valor de la respuesta 201. La contraseña de prueba se obtiene del usuario por privado.

```http
POST /api/auth/login
Content-Type: application/json

{"username":"UsuarioPrueba1","password":"<clave de prueba>"}
```

Respuesta 200 · `{"token":"<JWT>"}`. El nombre de usuario admite de 1 a 100 caracteres y la clave de 1 a 256. No recortes ni transformes la contraseña. Los nombres distinguen mayúsculas.

```http
POST /api/tasks
Authorization: Bearer <JWT>
Content-Type: application/json

{"title":"  Revisar informe  "}
```

Respuesta 201 · `{"id":7,"createdAt":"2026-12-16T15:30:00.000Z","priority":"Media","title":"Revisar informe","status":"Pendiente"}`.

```http
PATCH /api/tasks/7
Authorization: Bearer <JWT>
Content-Type: application/json

{"status":"En proceso"}
```

Respuesta 200 · `{"id":7,"createdAt":"2026-12-16T15:30:00.000Z","priority":"Media","title":"Revisar informe","status":"En proceso"}`.

```http
PATCH /api/tasks/7
Authorization: Bearer <JWT>
Content-Type: application/json

{"status":"Completada","comment":"  Aprobado  "}
```

Respuesta 200 · `{"id":7,"createdAt":"2026-12-16T15:30:00.000Z","priority":"Media","title":"Revisar informe","status":"Completada","comment":"Aprobado"}`.

```http
GET /api/tasks
Authorization: Bearer <JWT>
```

Respuesta 200 si solo existe esa tarea en el proceso actual.

```json
{
  "items": [
    {
      "id": 7,
      "createdAt": "2026-12-16T15:30:00.000Z",
      "priority": "Media",
      "title": "Revisar informe",
      "status": "Completada",
      "comment": "Aprobado"
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 10,
    "totalItems": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

```http
DELETE /api/tasks/7
Authorization: Bearer <JWT>
```

Respuesta 204 sin contenido. No llames a `response.json()` en ese caso. El siguiente GET en la misma instancia devolverá `items: []` y totales en cero.

## Recorrido de interfaz propuesto

1. **Acceso.** Mostrar usuario, contraseña, control de visibilidad y botón Ingresar. Usar etiquetas y autocomplete username/current-password. Permitir Enter, indicar carga e impedir envíos dobles. Descartar la contraseña al autenticar.
2. **Tablero.** Mostrar el nombre usado al iniciar sesión, Cerrar sesión y un control para actualizar. Hacer un GET por columna visible y leer el contador de pagination.totalItems. Diferenciar carga inicial, error, tablero vacío y columna vacía.
3. **Creación.** Campo Título, contador y botón Crear tarea. Validar la longitud del valor recortado. Explicar errores junto al campo. Mantener el texto si falla. Al recibir 201 actualizar la lista según los filtros activos, limpiar el campo y devolverle el foco.
4. **Tarjeta.** Mostrar el ID como prefijo visual, por ejemplo `#12 · Revisar informe`. El campo de edición, la búsqueda y el cuerpo de PATCH usan solo title, sin concatenar el ID. Al guardar, actualizar los resultados de la búsqueda activa aunque la tarea deje de coincidir. Resolver textos largos sin desbordes. Al iniciar, mover la tarjeta únicamente tras el 200. Al completar, ofrecer comentario opcional, contador, Cancelar y Confirmar. Permitir completar sin comentario. Mostrar el comentario devuelto como texto.
5. **Eliminación.** Si se acuerda confirmación, identificar la tarea por título y explicar que no se puede deshacer. Retirar la tarjeta al recibir 204. Si falla, conservarla hasta reconciliar con el servidor.
6. **Salida.** Descartar token, datos, formularios, errores y solicitudes pendientes. Al cambiar de cuenta no debe aparecer ni por un instante el tablero anterior.

### Organización sugerida

| Archivo o carpeta | Responsabilidad |
| --- | --- |
| src/app/layout.tsx | Idioma es-AR, metadatos y estilos globales |
| src/app/page.tsx | Entrada a la aplicación |
| src/components/TaskApp.tsx | Límite cliente, sesión y coordinación del flujo |
| src/components/LoginForm.tsx | Credenciales y estados de envío |
| src/components/TaskBoard.tsx y TaskCard.tsx | Columnas, contadores y acciones permitidas |
| src/components/TaskForm.tsx y CompleteTaskDialog.tsx | Alta y comentario final |
| src/lib/tasks-api.ts | fetch tipado, cabeceras, errores, AbortSignal y 204 |
| src/hooks/useTasks.ts | Páginas por columna y sesión, actualización y mutaciones pendientes |

Mantener las páginas de la sesión en un mapa por estado. Deshabilitar acciones concurrentes sobre la misma tarea. Cancelar lecturas viejas o ignorar respuestas de sesiones anteriores. Evitar que un GET iniciado antes de una mutación sobrescriba un cambio confirmado. No reintentar automáticamente operaciones de escritura tras un corte de red.

## Errores y recuperación

Los errores controlados tienen forma `{"error":"Transición inválida"}`. Decidí el comportamiento por código HTTP y operación. Prevé respuestas no JSON del proveedor y fallos de red.

| Situación | Comportamiento recomendado |
| --- | --- |
| 400 en login | Revisar campos. Si informa “Reintentá en unos segundos”, esperar antes de volver a intentar. El servidor verifica hasta dos claves simultáneas por proceso. |
| 400 al filtrar, crear o editar | Mantener el formulario. Mostrar la validación. Si hubo transición inválida, actualizar la lista antes de volver a actuar. |
| 401 en login | Mostrar “Usuario o contraseña incorrectos” sin indicar cuál falló. |
| 401 en tareas | Limpiar sesión y datos. Pedir nuevo ingreso. El JWT vence a la hora. |
| 403 | La tarea pertenece a otra cuenta. Mostrar acceso denegado y recargar la lista propia. No cerrar la sesión. |
| 404 | La tarea no existe en el proceso actual. Avisar y ofrecer actualizar. |
| 500, red o tiempo agotado | Mostrar error recuperable. Si falló una escritura, comprobar la lista antes de repetirla para evitar duplicados. |

### Memoria y Vercel

El mapa de tareas y el contador viven en un proceso Node.js. En Vercel las solicitudes pueden llegar a procesos diferentes. Se pueden observar listas vacías, tareas distintas con el mismo ID o respuestas 403/404 tras una creación exitosa. Un JWT válido no garantiza continuidad del estado.

No ocultes esa limitación guardando tareas en localStorage, IndexedDB o servicios externos. Si una respuesta contradice lo mostrado, interrumpí la acción y ofrecé actualizar. El contrato no tiene versiones ni identificadores globales para distinguir todas las colisiones. No prometas recuperación. Para una demostración reproducible usá una sola instancia local.

## Seguridad, accesibilidad y calidad

- La propuesta de JWT en memoria implica volver a ingresar al recargar. Cerrar sesión localmente no revoca un token emitido. No incluyas claves, hashes ni JWT en URLs, logs, archivos públicos, ejemplos ejecutables o variables NEXT_PUBLIC.
- Renderizá los valores de usuario como texto de React. Evitá HTML sin sanitizar. No envíes el token a orígenes externos.
- **Revisar antes de integrar la página**. [next.config.mjs](next.config.mjs) aplica una CSP global con script-src 'self' y default-src 'none'. Puede bloquear scripts de inicialización de Next.js y fuentes. Comprobá la hidratación, la consola y los controles con el build de producción. Si requiere ajustes, consultá antes de cambiar las cabeceras. Evaluá una política con nonce para las páginas sin debilitar la API ni Swagger.
- Usá HTML semántico, foco visible, navegación completa con teclado y mensajes de estado anunciados mediante aria-live. Los diálogos deben admitir Escape y devolver el foco a un control disponible. Identificá cada estado con texto además del color.
- Verificá móvil y escritorio, zoom, títulos de 100 caracteres sin espacios, comentarios largos y reducción de movimiento. Evitá dependencias pesadas para acciones simples.

## Verificación y entrega

En esta carpeta ya existe configuración local. Para un clon nuevo seguí el README. Las cuentas son `UsuarioPrueba1` y `UsuarioPrueba2`. La contraseña compartida de prueba no se distribuye con este documento.

```powershell
npm run dev -- -H 127.0.0.1
```

Abrí [la aplicación](http://127.0.0.1:3000/) y [Swagger](http://127.0.0.1:3000/api/docs) con el mismo host. Si usás 127.0.0.1 en el navegador, usalo para ambos. Detené desarrollo con Ctrl+C antes de compilar y verificar producción.

```powershell
npm test
npm start -- -H 127.0.0.1
```

El comando npm test compila y ejecuta las pruebas HTTP existentes en una instancia aislada. Estas pruebas no cubren la interfaz. Agregá pruebas del flujo visual y documentá cómo ejecutarlas. Para simular la pérdida de estado, creá tareas, detené el servidor, volvé a ejecutar npm start en el mismo puerto y consultá de nuevo. La lista empieza vacía. No vuelvas a usar IDs anteriores.

### Lista de aceptación

- [ ] Login correcto e incorrecto, cierre de sesión, token vencido y cambio de usuario sin datos cruzados.
- [ ] Crear con 5 y 100 caracteres. Rechazar 4, 101 y solo espacios. Verificar trim al editar en ambos estados abiertos y bloqueo del título en completadas.
- [ ] Probar fecha local, prioridad predeterminada y bloqueo al completar. Combinar estados y prioridades con búsqueda parcial acentuada, verificar ambos órdenes y limpiar filtros.
- [ ] Paginar una columna sin mover las otras, cambiar filtros y verificar que vuelvan a la página 1. Mover la última tarjeta de una página y comprobar los totales y la recuperación de página.
- [ ] Recorrer los tres estados sin saltos, retrocesos ni acciones repetidas. Verificar contadores.
- [ ] Agregar, editar y borrar el comentario en completadas sin enviar status. Cancelar la finalización. Completar sin comentario, con espacios y con 100 caracteres. Rechazar 101.
- [ ] Eliminar en los tres estados. Verificar que 204 no produce un error de lectura JSON.
- [ ] Probar carga, lista vacía, errores 400/401/403/404/500, desconexión y doble clic. Simular errores de manera controlada si la UI impide producirlos.
- [ ] Verificar aislamiento con dos usuarios, reinicio local y respuesta tardía tras logout.
- [ ] Probar teclado y móvil, confirmar que hidrata en producción y que Swagger sigue funcionando.
- [ ] Entregar resumen de cambios, comandos, resultados realmente verificados y limitaciones pendientes.
