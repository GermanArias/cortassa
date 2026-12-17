# Cortassa · Entrega para el chat de despliegue en Vercel

## Encargo y permisos

Prepará el despliegue de Cortassa Perfumerías como una única aplicación Next.js con frontend y API en el mismo origen. Empezá con una revisión de solo lectura y presentá las decisiones pendientes en un mensaje numerado, con tu recomendación.

**Este documento no autoriza a publicar.** Antes de importar el repositorio, vincular Git, hacer push o ejecutar una acción que pueda iniciar un despliegue, confirmá con el usuario el proyecto, equipo, origen del código y entorno. Recomendación inicial: una Preview con acceso restringido y datos ficticios. Pedí autorización aparte para producción. Consultá antes de cambiar el backend, la seguridad, el almacenamiento o una decisión relevante. No muestres secretos en el chat.

## Estado de la entrega

- Next.js 16.5.2 con App Router, React 19.3.1, TypeScript y Zod. La raíz contiene package.json y package-lock.json. Revisá [AGENTS.md](AGENTS.md) antes de escribir código.
- [README](README.md) y [guía de integración](FRONTEND.md). El contrato publicado está en [OpenAPI](public/openapi.json). La aplicación usa rutas relativas bajo /api. No requiere una URL pública del backend.
- Login JWT en memoria, lista y Kanban responsive, tema claro y oscuro, filtros y paginación por columna. La recarga exige iniciar sesión nuevamente. Solo se guardan preferencias visuales en el navegador.
- En la última revisión local pasaron el build, las 16 pruebas HTTP y las dos pruebas de navegador en Edge. No se verificó un entorno remoto. Se observó un 404 del favicon de Swagger sin impacto funcional.
- **Git:** al preparar la entrega, los archivos del proyecto figuraban sin seguimiento. Comprobá el estado actual con git status --short, git remote -v y git log -1. No presupongas que hay una revisión publicada. Si falta el código en el remoto, acordá cómo transferirlo antes de continuar.

## Configuración propuesta

| Ajuste | Valor |
| --- | --- |
| Framework | Next.js |
| Root Directory | Carpeta que contiene package.json, normalmente la raíz |
| Node.js | 24.x según README. Validar con esa versión antes de publicar. La máquina de desarrollo tenía Node 26 |
| Instalación | npm ci con el lockfile del proyecto |
| Build Command | npm run build |
| Output Directory | Predeterminado de Next.js |
| Ejecución | Node.js para las rutas que usan crypto y scrypt |

El ciclo prebuild ejecuta scripts/swagger.mjs y genera public/swagger a partir de swagger-ui-dist. Invocar directamente next build omite ese paso. Verificá que se incluyan scripts/, src/, public/cortassa.png, public/docs.js, public/openapi.json y los archivos de configuración. Excluí .env*, .next/, node_modules/ y registros locales. No hace falta exportación estática, un servidor separado, npm start como comando de compilación ni un vercel.json adicional.

## Variables privadas

Definí estas tres variables **solo del lado servidor**, con valores independientes para Preview y Production. No uses el prefijo NEXT_PUBLIC_.

| Nombre | Uso |
| --- | --- |
| JWT_SECRET | Secreto aleatorio para firmar y verificar JWT |
| USER_1_HASH | Credencial scrypt con formato sal:hash de UsuarioPrueba1 |
| USER_2_HASH | Credencial scrypt con formato sal:hash de UsuarioPrueba2 |

Para generar un juego nuevo, seguí el procedimiento de [README.md](README.md) en una copia limpia y privada sin .env.local. npm run setup toma TEST_PASSWORD como entrada temporal y genera .env.local solo si todavía no existe. No borres ni sobrescribas el archivo local del usuario. La contraseña compartida es solo para demostración. No configures TEST_PASSWORD en Vercel ni ejecutes setup durante el build remoto.

Pedí al usuario que cargue los valores por un canal privado en la configuración del entorno correspondiente. Verificá nombres y alcance sin imprimir valores, hashes ni tokens. Los cambios de variables se aplican en un despliegue nuevo. No promociones una compilación de prueba dando por hecho que ya usa credenciales de producción.

## Limitación principal y seguridad

Las tareas y los ID viven en memoria por proceso. En Vercel, llamadas consecutivas pueden llegar a instancias distintas. Incluso con JWT válido puede haber listas vacías, contadores inconsistentes, ID reutilizados o respuestas 403/404. Una reversión de versión no recupera tareas. Usá exclusivamente datos ficticios. Para una demostración reproducible, usá una sola instancia local. No agregues persistencia sin autorización.

Conservá el renderizado dinámico de / y el nonce por solicitud de [src/proxy.ts](src/proxy.ts). [next.config.mjs](next.config.mjs) mantiene la política original de la API y Swagger. No habilites scripts inline indiscriminadamente ni caché compartida para la página o los datos privados. Si se plantea uso con datos reales, consultá primero sobre persistencia, credenciales individuales y límites de solicitudes.

## Verificación antes de publicar

En una copia limpia de trabajo con Node y Microsoft Edge disponibles:

~~~sh
npm ci
npm test
npm run test:browser
~~~

npm test ya compila. Las pruebas levantan servidores aislados con credenciales efímeras. Ejecutá las pruebas de navegador localmente, fuera del build de Vercel. Registrá la versión de Node, la revisión de Git y los resultados reales. Si falla una prueba, explicá el motivo antes de recomendar una publicación.

## Verificación después de una Preview autorizada

- [ ] Confirmar URL HTTPS, revisión, entorno, acceso y éxito del build. Revisar errores de funciones sin exponer datos sensibles.
- [ ] Abrir / dos veces y verificar que el nonce cambie, que el tema responda y que no haya errores de hidratación o CSP.
- [ ] Verificar /api/docs, /openapi.json y los recursos de Swagger. Desde una sesión con acceso a la Preview, GET /api/tasks sin JWT de la aplicación debe devolver 401.
- [ ] Probar ambas cuentas, cerrar sesión y comprobar que no se mezclen datos. No compartir capturas con tokens.
- [ ] Crear una tarea ficticia, cambiar prioridad, iniciar, completar con comentario y eliminar. DELETE devuelve 204 sin cuerpo. Verificar filtros, orden y paginación en escritorio y celular.
- [ ] Distinguir errores de configuración de las limitaciones por instancia. Si un resultado es ambiguo, repetir localmente sin reutilizar ID antiguos.

Entregá URL, revisión, pruebas realizadas, limitaciones y decisión pendiente. Si hay una regresión, detené la promoción e identificá la última versión válida. Consultá antes de revertir o cambiar producción.

## Referencias oficiales

- [Next.js en Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs)
- [Versiones de Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Variables de entorno](https://vercel.com/docs/environment-variables)
