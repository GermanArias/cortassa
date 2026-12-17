# Cortassa Perfumerías · Gestión de tareas

Aplicación de demostración para una prueba técnica. Permite organizar tareas personales en una lista o un tablero Kanban, filtrar por título, prioridad y estado, y seguir el avance desde el celular o la computadora.

## Recorrido de demostración

1. Iniciá sesión con `UsuarioPrueba1` para ver tareas de inventario o con `UsuarioPrueba2` para ver tareas comerciales. Las credenciales se comparten por separado.
2. Abrí el tablero, cambiá la prioridad de una tarea pendiente e iniciala. Completala con un comentario y buscala en la lista.
3. Cerrá sesión y entrá con la otra cuenta para comprobar que las tareas son independientes.

Al arrancar cada instancia se crean cinco tareas por cuenta con distintas fechas y prioridades. Los estados se sortean garantizando al menos una tarea pendiente, una en proceso y una completada por usuario. Las completadas incluyen comentarios. Eliminar todas las tareas o volver a iniciar sesión no regenera los ejemplos en esa instancia.

**Usá solo datos ficticios.** Las cuentas de prueba son compartidas. Para una presentación reproducible, ejecutá una sola instancia local. En Vercel los cambios pueden perderse o variar entre solicitudes.

## Arquitectura

Next.js 16 (App Router), React 19 y TypeScript sirven la interfaz y la API desde el mismo origen. TanStack Query administra las consultas por sesión. Zod valida los datos y el servidor autentica con JWT y scrypt.

| Directorio | Responsabilidad |
| --- | --- |
| `src/app`, `src/components`, `src/hooks` | Página, controles y consultas de la interfaz |
| `src/app/api`, `src/Endpoints` | Rutas HTTP, autenticación de solicitudes y respuestas |
| `src/Contract`, `src/Validation` | Tipos y esquemas de validación |
| `src/Services` | Autenticación, transiciones, filtros y paginación |
| `src/RepositoryInMemory` | Tareas por usuario y generación inicial de ejemplos |

## Instalación local

Usá Node.js 24.x, npm y PowerShell 7. En una copia nueva, elegí una contraseña local para ambas cuentas. El comando de preparación crea `.env.local` con un secreto JWT y dos hashes scrypt con sales independientes. Si el archivo ya existe, se conserva. Nunca lo publiques.

```powershell
npm ci
$env:TEST_PASSWORD = Read-Host 'Clave de prueba' -MaskInput
try { npm run setup } finally { Remove-Item Env:TEST_PASSWORD }
npm test
npm start -- -H 127.0.0.1
```

Abrí [la aplicación local](http://127.0.0.1:3000/). Para desarrollo con recarga, detené el servidor y ejecutá `npm run dev -- -H 127.0.0.1`.

## API y recorrido en Swagger

1. Abrí [Swagger UI](http://127.0.0.1:3000/api/docs). En POST /api/auth/login elegí Try it out, ingresá UsuarioPrueba1 y su clave en username y password. Ejecutá y copiá el valor de token en Authorize sin el prefijo Bearer.
2. En POST /api/tasks enviá `{"title":"  Comprar leche  "}`. Esperá 201 con título recortado, estado Pendiente e id entero. Usá el id devuelto en los pasos siguientes.
3. GET /api/tasks devuelve 200 y una página de tareas propias. Probá PATCH /api/tasks/{id} con `{"status":"Completada"}`. Debe devolver 400 por saltar un paso.
4. Enviá `{"status":"En proceso"}` y luego `{"status":"Completada","comment":"  Listo  "}`. Ambos devuelven 200. El comentario queda como Listo. Si está vacío se omite. El título es inmutable y no se puede retroceder.
5. Repetí el login con UsuarioPrueba2 y reemplazá el token en Authorize. Verás las tareas comerciales de la segunda cuenta. DELETE sobre el id anterior devuelve 403.
6. Volvé al primer token. DELETE devuelve 204 sin cuerpo. Repetilo para ver 404. Con Logout en Authorize, GET devuelve 401.

Para compartir la colección importá [OpenAPI JSON](public/openapi.json) en Postman o Swagger Editor. En Postman elegí como base http://127.0.0.1:3000 o el origen HTTPS del despliegue. El archivo también está en /openapi.json. No incluye claves ni tokens.

## Fecha, prioridad y filtros del servidor

Cada tarea incluye `createdAt` en UTC ISO 8601, asignada por el servidor e inmutable, y `priority` con uno de los valores `Baja`, `Media` o `Alta`. POST acepta `{"title":"Comprar café","priority":"Alta"}`. Omitir la prioridad asigna Media.

PATCH acepta `{"priority":"Baja"}` sin avanzar el estado. También permite cambiar prioridad al avanzar, por ejemplo `{"status":"En proceso","priority":"Alta"}`. La tarea debe estar pendiente o en proceso antes del cambio. Una vez completada solo admite eliminación. Si falla la transición, no cambia ningún campo.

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

Ejemplo de la primera página de Pendiente con una sola tarea en esa columna.

```json
{
  "items": [
    {
      "id": 7,
      "createdAt": "2026-12-16T15:30:00.000Z",
      "priority": "Media",
      "title": "Revisar informe",
      "status": "Pendiente"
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

Para probar en una instancia local, eliminá primero los ejemplos de tu cuenta, creá tres tareas y avanzá una a En proceso. Consultá Pendiente con pageSize=1 en las páginas 1 y 2. Los IDs deben ser distintos y totalItems debe ser 2. Consultá En proceso con page=1 y pageSize=1 y verificá que totalItems sea 1. La página 3 de Pendiente con ese tamaño devuelve 200 sin elementos. Probá page=0 y pageSize=101 por separado y verificá que ambos devuelvan 400.

### Prueba manual adicional en Swagger

En la misma sesión, creá “Comprar café” con prioridad Alta y “Café molido” sin prioridad. Verificá que ambas respuestas incluyan fecha UTC y que la segunda tenga prioridad Media. Ejecutá la consulta anterior. Cambiá la segunda a Baja mediante PATCH y repetí la consulta. De esas dos tareas solo debe quedar la primera. Completala pasando por En proceso y verificá que cambiar su prioridad devuelva 400. Repetí GET sin filtros para ver ambas.

## Límites y despliegue

Cada proceso tiene su propio mapa y contador global de IDs desde 1. Reiniciar con Ctrl+C y npm start descarta los cambios, vuelve a generar los ejemplos y reinicia los IDs. En Vercel dos solicitudes pueden llegar a instancias distintas incluso con el mismo JWT. Una lista diferente, un 403, un 404 o un ID reutilizado pueden deberse a eso. Volvé a crear la tarea localmente y repetí el recorrido completo en el mismo proceso. Los datos perdidos no se pueden recuperar.

En Vercel seleccioná Next.js, raíz del repositorio, Node.js 24.x, instalación con `npm ci`, compilación con `npm run build` y salida predeterminada. El paso `prebuild` copia Swagger UI a `public/swagger`. La API usa el runtime de Node.js. No se requiere una URL de backend separada.

| Variable privada | Uso |
| --- | --- |
| `JWT_SECRET` | Secreto aleatorio exclusivo del entorno para firmar JWT |
| `USER_1_HASH` | Credencial scrypt de UsuarioPrueba1 en formato sal:hash |
| `USER_2_HASH` | Credencial scrypt de UsuarioPrueba2 en formato sal:hash |

Configurá las tres variables en el servidor antes del despliegue. Para conservar las contraseñas de demostración, usá los hashes originales por un canal privado. No definas `TEST_PASSWORD` en Vercel ni ejecutes `setup` en la compilación remota.
 Las cuentas con clave compartida son solo para pruebas. Antes de exponer datos reales usá claves individuales y límites de solicitudes en el perímetro. El servidor limita a dos verificaciones scrypt simultáneas por proceso y responde 400 si se supera ese límite. No hay cuota de tareas. El 403 revela que el ID existe sin exponer su contenido.

El JWT HS256 dura una hora. Para clientes externos usá Authorization con Bearer seguido del token y Content-Type application/json para los cuerpos de hasta 4096 bytes. El título admite de 5 a 100 caracteres tras trim y el comentario hasta 100. La documentación es pública. Las tareas requieren autenticación.

## Acceso web

Abrí / en el mismo servidor que la API. La página se renderiza por solicitud para que src/proxy.ts genere un nonce nuevo. El proxy solo aplica a / y mantiene la política original de Swagger y la API. El cliente inicializa Zod en modo jitless antes de importar los esquemas compartidos.

El JWT vive en memoria. Recargar o cerrar sesión descarta la sesión local sin revocar el token emitido. Solo se guardan las preferencias de tema y tamaño de página.

La prueba de API comprueba los ejemplos de ambas cuentas y su aislamiento. Las pruebas de navegador eliminan los ejemplos en servidores aislados antes de ejercitar los flujos desde una lista vacía.


### Mis tareas

La lista usa TanStack Query con una caché por sesión. La API ordena por fecha descendente y pagina de a 5, 10 o 20. Para mostrar progreso general se consultan los tres estados con pageSize=1 y se leen sus totales. Cambiar de página conserva esos contadores. Las escrituras no se reintentan automáticamente.

El botón de prioridad permite modificarla mientras la tarea esté abierta. El título queda fijo desde el alta. Completar admite un comentario opcional y bloquea cambios posteriores. La prueba de navegador también cubre este flujo, los filtros por estado, la recuperación de página tras eliminar y el reintento ante un error de lectura.

### Tablero

La lista y el tablero conservan la búsqueda, la selección múltiple de estados y prioridades y el orden. La búsqueda espera 300 ms. La API realiza la comparación, el filtrado y el ordenamiento antes de paginar.

Desde 960 px se muestran las columnas elegidas y se puede arrastrar una tarjeta al estado siguiente. En pantallas más angostas se consulta la pestaña activa. Los botones Iniciar y Completar funcionan también con teclado y en pantallas táctiles.

Cada columna consulta su propio estado, muestra pagination.totalItems y recuerda únicamente su tamaño de página en localStorage. Los filtros y el orden reinician las páginas. Cambiar el tamaño reinicia solo la columna correspondiente. Al mover se actualizan origen y destino visibles. Si una página deja de existir se solicita la última disponible.

La prueba de navegador comprueba las consultas por columna, arrastre, cancelación, recuperación de página, búsqueda y combinación de filtros con la API real en una instancia aislada.

### Verificación visual y accesibilidad

Con Microsoft Edge instalado, ejecutá npm test y después npm run test:browser. Las dos pruebas de navegador se ejecutan en serie con la compilación de producción local, en puertos efímeros y con credenciales generadas para cada proceso. La prueba de calidad combina teclado, controles de foco, tamaños móviles y de escritorio y reglas automáticas WCAG 2.0/2.1 A y AA de axe-core. No sustituye la revisión con lectores de pantalla.

Para conservar capturas, definí CAPTURES=1 en el entorno antes de ejecutar las pruebas de navegador. Se escriben en .next y pueden desaparecer al recompilar. Las respuestas de error y los cortes de red se simulan desde Playwright sin cambiar la API.
