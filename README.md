# Cortassa · Gestión de tareas

[Aplicación en Vercel](https://cortassa.vercel.app/) · [Repositorio en GitHub](https://github.com/GermanArias/cortassa) · [Swagger UI](https://cortassa.vercel.app/api/docs) · [OpenAPI JSON](https://cortassa.vercel.app/openapi.json)

Cada usuario tiene su propia lista y un tablero Kanban. Ambos consumen la misma API. Esta rama usa SQLite local. Los enlaces públicos corresponden a la versión anterior. Para esta migración usá [Swagger local](http://localhost:3000/api/docs).

## Ejecución local

Usá Node.js 24.x y npm desde la copia que contiene la rama local `codex/sqlite-migration`. SQLite viene integrado. Si ya tenés las dependencias y `.env.local`, alcanza con ejecutar `npm run dev`. Para la primera instalación con PowerShell 7 elegí una contraseña local.

```powershell
git switch codex/sqlite-migration
npm ci
$env:TEST_PASSWORD = Read-Host 'Clave local' -MaskInput
try { npm run setup } finally { Remove-Item Env:TEST_PASSWORD }
npm run dev
```

En Bash, reemplazá las dos líneas de la clave por `read -rs -p "Clave local: " clave` y luego `TEST_PASSWORD="$clave" npm run setup && unset clave`.

Abrí [la aplicación local](http://localhost:3000/) e ingresá como `UsuarioPrueba1` o `UsuarioPrueba2` con la clave elegida. Cada cuenta empieza con cinco ejemplos. El setup conserva cualquier `.env.local` existente. Para probar la compilación de producción, detené desarrollo y ejecutá `npm run build` y después `npm start`.

## Recorrido de prueba

1. Creá “Revisar stock” con prioridad Alta. Editá el título y buscá una parte del nuevo texto.
2. En el tablero, elegí **Iniciar** y luego **Completar**. El flujo es Pendiente → En proceso → Completada, sin saltos ni retrocesos.
3. Agregá un comentario. Al completar se bloquean título y prioridad. Podés editar o vaciar el comentario y eliminar la tarea.
4. Cambiá de cuenta para verificar el aislamiento. Volvé a la primera, eliminá la tarea y comprobá que desaparezca de ambas vistas.

**Prueba de persistencia.** Cambiá el tema y los filtros. Detené el servidor con Ctrl+C y volvé a iniciarlo desde la misma carpeta. Ingresá otra vez. Las tareas y las preferencias deben seguir ahí y las bajas no se regeneran. La búsqueda y la página actual se reinician. Si la versión anterior en Vercel pierde el estado de su instancia, repetí el recorrido en local.

## Decisiones técnicas

- **Interfaz.** React y Next.js App Router con TypeScript. La lista facilita editar y filtrar. El tablero pagina cada columna por separado. Desde 960 px permite arrastrar tarjetas y en móvil muestra pestañas por estado. Los botones también permiten avanzar con teclado o pantalla táctil.
- **Datos.** Los componentes delegan las consultas en hooks de TanStack Query y en un cliente HTTP. La interfaz distingue carga, lista vacía y error con reintento. El servidor filtra y ordena antes de paginar.
- **Capas.** Las rutas de `src/app/api` y `Endpoints` manejan HTTP. `Contract` define tipos y la interfaz del repositorio. `Validation` comparte esquemas Zod entre formularios y API. `Services` aplica las reglas antes de modificar datos. `RepositorySQLite` separa los registros por propietario y usa SQL parametrizado, transacciones e índices parciales. La tabla de transiciones define los avances válidos.
- **Seguridad.** Las claves se verifican con scrypt y sales independientes. El JWT vence en una hora y se mantiene en memoria del navegador. Recargar requiere volver a ingresar. La API comprueba el propietario en cada operación. La página usa una política de seguridad de contenido con un nonce por solicitud.
- **Configuración.** El setup genera `JWT_SECRET`, `USER_1_HASH` y `USER_2_HASH`. Los hashes inicializan las cuentas una sola vez. La ruta por defecto es `.data/cortassa.sqlite` y se cambia con `CORTASSA_DB_PATH`. Consultá GUIA_SQLITE.md para respaldos y diagrama. Esta rama requiere un adaptador remoto antes de desplegarse en Vercel. No publiques `.env.local`. Las cuentas compartidas son de demostración.

## API

En [Swagger local](http://localhost:3000/api/docs), ejecutá `POST /api/auth/login` con `username` y `password`. Copiá el `token` de la respuesta 200 en **Authorize**. En otros clientes usá `Authorization: Bearer <token>` y JSON para los cuerpos.

- `GET /api/tasks` devuelve 200 con `items` y `pagination`. Ejemplo para una columna, `?status=Pendiente&priority=Alta&title=stock&page=1&pageSize=10`.
- `POST /api/tasks` acepta `{"title":"Revisar stock"}` y devuelve 201. El título requiere entre 5 y 100 caracteres tras quitar espacios exteriores. La prioridad predeterminada es Media.
- `PATCH /api/tasks/{id}` devuelve 200 con la tarea actualizada. En tareas abiertas permite editar título, prioridad o avanzar. En completadas solo acepta `comment` de hasta 100 caracteres.
- `DELETE /api/tasks/{id}` realiza una baja lógica y devuelve 204 sin cuerpo.
- `GET /api/settings` y `PATCH /api/settings` consultan y guardan tema, vista, filtros de estado y prioridad, orden y tamaños de página de la lista y del tablero.
- `GET /api/catalogs/statuses` y `GET /api/catalogs/priorities` devuelven los catálogos activos.

Las tareas incluyen createdAt, updatedAt y completedAt en UTC. La fecha de finalización queda en null hasta completar. La fecha de baja es interna.

Los errores distinguen datos o transición inválidos (400), credenciales inválidas o vencidas (401), tarea ajena (403) y tarea inexistente en la instancia (404).

## Verificación

Con el servidor de desarrollo detenido, ejecutá `npm test` para compilar y probar la API y la persistencia entre procesos. Después ejecutá `npm run test:browser` con Microsoft Edge instalado. Playwright prueba el flujo, filtros, paginación y recuperación de errores en móvil y escritorio. axe-core realiza controles automáticos de accesibilidad.
