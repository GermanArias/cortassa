# Cortassa · SQLite en tu computadora

Para trabajar en local alcanza con Node.js 24.x y npm. Node incluye el módulo `node:sqlite`. No hace falta crear una cuenta, instalar un servidor de base de datos ni descargar un programa para abrir SQLite.

La rama local `codex/sqlite-migration` usa SQLite. Las pruebas utilizan archivos aislados en .next.

## 1. Preparar Node en PowerShell 7

Abrí una terminal en la carpeta que contiene `package.json`. Si hay un servidor de desarrollo activo, detenelo con Ctrl+C antes de instalar dependencias.

```powershell
git branch --show-current
node --version
Get-Command node -All | Select-Object Version, Source
```

Si aparece otra versión primero y ya tenés Node 24 instalado, podés seleccionarlo solo para esta terminal.

```powershell
$node24 = Get-Command node.exe -All | Where-Object { $_.Version.Major -eq 24 } | Select-Object -First 1
if (-not $node24) { throw 'Instalá Node 24.x con npm antes de seguir.' }
$env:Path = (Split-Path $node24.Source) + ';' + $env:Path
node --version
```

Verificá que figure `v24.x`. Comprobá el módulo y prepará las dependencias del proyecto. El primer comando debe imprimir `function`. Algunas versiones de Node también muestran un aviso experimental.

```powershell
node -p "typeof require('node:sqlite').DatabaseSync"
npm ci
```

## 2. Conservar las cuentas locales

Si ya existe `.env.local`, conservá el archivo y usá las contraseñas actuales. En una copia nueva, este bloque pide una contraseña compartida de demostración sin mostrarla y elimina la variable temporal al terminar.

```powershell
if (-not (Test-Path -LiteralPath .env.local)) {
    $env:TEST_PASSWORD = Read-Host 'Clave local de prueba' -MaskInput
    try {
        npm run setup
        if ($LASTEXITCODE -ne 0) { throw 'Falló la preparación local.' }
    } finally {
        Remove-Item Env:TEST_PASSWORD -ErrorAction SilentlyContinue
    }
}
```

El script genera `JWT_SECRET`, `USER_1_HASH` y `USER_2_HASH`. El inicio de desarrollo también ejecuta el script mediante `predev` y respeta el archivo existente. La preparación de credenciales y la creación de la base ocurren en momentos distintos.

## 3. Elegir el archivo y arrancar

La ruta prevista por defecto es `.data/cortassa.sqlite` desde la raíz del proyecto. Usala únicamente si Git excluye la carpeta. Podés verificarlo con `git check-ignore -v .data/cortassa.sqlite`. Si no aparece una regla, elegí una ubicación fuera del repositorio antes de iniciar.

En Windows, esta opción mantiene la base fuera de Git. Repetí el bloque en cada terminal nueva para seguir usando el mismo archivo.

```powershell
$carpeta = Join-Path $env:LOCALAPPDATA 'Cortassa'
New-Item -ItemType Directory -Force -Path $carpeta | Out-Null
$env:CORTASSA_DB_PATH = Join-Path $carpeta 'cortassa.sqlite'
```

También podés definir `CORTASSA_DB_PATH` en `.env.local` con una ruta absoluta al archivo. Para volver a la ruta predeterminada, quitá solo esa variable del archivo y de la terminal. Cambiar la ruta no mueve las tareas.

```powershell
npm run dev -- -H 127.0.0.1
```

Abrí [Cortassa local](http://127.0.0.1:3000/) o el puerto que indique Next.js. Iniciá sesión con `UsuarioPrueba1` o `UsuarioPrueba2`.

Con la migración integrada, el primer acceso que necesite la base debe crear el archivo, aplicar las migraciones pendientes e inicializar las dos cuentas una sola vez usando los hashes locales. Los siguientes arranques deben reutilizar los datos y aplicar únicamente migraciones nuevas. No asumas que editar los hashes en el archivo de entorno actualiza cuentas ya creadas.

## 4. Comprobar que los datos persisten

1. Entrá con `UsuarioPrueba1` y creá una tarea identificable, por ejemplo «Control de stock SQLite». Editá su título y anotá el texto final.
2. Cerrá sesión y verificá con `UsuarioPrueba2` que la tarea no aparezca.
3. Detené el servidor con Ctrl+C. Volvé a iniciarlo en la misma terminal, con la misma ruta.
4. Entrá de nuevo con la primera cuenta. El título editado debe seguir ahí una sola vez. Recargar la página por sí solo no prueba la persistencia.
5. Eliminá la tarea de prueba y repetí el reinicio. La tarea debe seguir eliminada.

Si falla, verificá la rama, la versión activa de Node, la ruta y los permisos de escritura. No borres la base ni regeneres credenciales para diagnosticar el problema.

## 5. Hacer una copia segura

Detené el servidor y cerrá cualquier visor de SQLite. Copiá la carpeta de datos a una ubicación privada y protegida fuera del repositorio. Incluí los archivos auxiliares del mismo nombre si existen, como `-wal`, `-shm` o `-journal`. Evitá copiar un archivo abierto mientras se escribe.

Para verificar el respaldo, duplicalo en otra carpeta y apuntá `CORTASSA_DB_PATH` a esa copia de trabajo. Comprobá el acceso y las tareas antes de restaurar nada sobre el original. Volvé luego a la ruta habitual. Guardá las credenciales por separado. La base contiene datos de usuarios y hashes. No subas la base, sus copias ni `.env.local` a GitHub, al chat o a un despliegue.

## 6. Persistencia en Vercel

En Vercel, el servidor usa Turso mediante `@libsql/client/web`. La integración proporciona `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`. Mantené ambas variables en el servidor. La base remota se inicializa mediante las mismas migraciones y datos de demostración que en local. Los datos de la PC quedan separados.

Para una Preview, conectá una base de pruebas independiente y usá secretos de autenticación exclusivos de ese entorno. No ejecutes las pruebas automatizadas contra producción.

## 7. Modelo entidad-relación

```mermaid
erDiagram
    Users ||--o{ Tasks : posee
    TaskStatuses ||--o{ Tasks : estado
    TaskPriorities ||--o{ Tasks : prioridad
    TaskStatuses ||--o{ TaskStatusTransitions : origen
    TaskStatuses ||--o{ TaskStatusTransitions : destino
    Users ||--|| UserSettings : configura
    Users ||--o{ UserColumnSettings : pagina
    TaskStatuses ||--o{ UserColumnSettings : columna
    Users ||--o{ UserStatusFilters : selecciona
    Users ||--o{ UserPriorityFilters : selecciona
    TaskStatuses ||--o{ UserStatusFilters : filtra
    TaskPriorities ||--o{ UserPriorityFilters : filtra
    SchemaMigrations {
        INTEGER version PK
        TEXT name
        TEXT appliedAt
    }
```

El [esquema SQL](src/Database/schema.ts) incluye claves foráneas, restricciones e índices parciales para tareas activas. [Las migraciones](src/Database/migrations.ts) se aplican dentro de una transacción al abrir la base. La versión 1 crea las tablas y catálogos. La versión 2 carga los usuarios, las preferencias y las tareas de ejemplo una sola vez. Las bajas quedan registradas internamente en deletedAt.
