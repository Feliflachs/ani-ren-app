# Ani-Ren: árbol de la app y flujos

Guía del código revisado el 5 de noviembre de 2026. Los árboles agrupan los archivos principales para explicar el funcionamiento; no incluyen dependencias, imágenes individuales ni todos los tests.

## 1. Las tres partes

```mermaid
flowchart LR
    Persona[Persona usando la app] --> Front[Frontend: pantallas Expo y React Native]
    Front -->|Peticiones HTTP a /api| Back[Backend: Express y TypeScript]
    Back -->|Prisma lee y escribe| DB[(SQLite: prisma/dev.db)]
    Back -->|Respuesta JSON| Front
    Back --> Proveedores[Jikan / AniList / TMDB según la función]
    Front -->|Carga de imágenes| Imagenes[Avatares del backend y portadas externas]
```

- **Frontend:** dibuja las pantallas, maneja los botones y muestra datos. Se ejecuta en el navegador o teléfono.
- **Backend:** comprueba quién hace cada pedido, valida datos, aplica las reglas y consulta la base. Se ejecuta como un servidor.
- **Base de datos:** conserva usuarios, publicaciones, estrellas, comentarios y relaciones aunque cierres la app.
- **API:** las direcciones que el frontend puede consultar en el backend, como `/api/reviews`.
- **Prisma:** la herramienta que usa el backend para trabajar con las tablas.

El frontend no abre `dev.db` directamente. Pide los datos al backend.

## 2. Árbol de pantallas del frontend

```text
ani-ren-app/
├── app/                             Pantallas y navegación
│   ├── _layout.tsx                  Proveedores, sesión y rutas protegidas
│   ├── index.tsx                    Decide si ir al login o al inicio
│   ├── login/
│   │   ├── index.tsx                Iniciar sesión
│   │   └── crear-cuenta.tsx          Registro
│   ├── (tabs)/                      Las cinco pestañas principales
│   │   ├── _layout.tsx              Barra inferior e iconos
│   │   ├── inicio.tsx               Para ti, Siguiendo y Descubrir
│   │   ├── explorar.tsx             Entrada a exploración y tendencias
│   │   ├── crear.tsx                Entrada a crear contenido
│   │   ├── aura.tsx                 Progreso, puntos y misiones
│   │   └── perfil.tsx               Tu perfil
│   ├── inicio/review/[id].tsx        Detalle de review O posteo y comentarios
│   ├── crear/
│   │   ├── posteo.tsx               Escribir o editar un posteo
│   │   └── review/escribir.tsx       Registrar estrellas y escribir una review
│   ├── explorar/
│   │   ├── anime/[id].tsx            Ficha de un anime
│   │   ├── busqueda.tsx              Buscar animes, publicaciones, usuarios y listas
│   │   ├── tops.tsx                  Rankings de anime
│   │   └── mapa/
│   │       ├── index.tsx             Mapa y selección de país
│   │       └── [pais].tsx            Detalle y reviews de un país
│   ├── perfil/
│   │   ├── usuario/[id].tsx          Perfil público de otra persona
│   │   ├── editar.tsx               Nombre, biografía y avatar
│   │   ├── comunidad.tsx            Amigos, seguidores y siguiendo
│   │   ├── biblioteca.tsx           Vistos, pendientes y favoritos
│   │   ├── reviews.tsx              Publicaciones del perfil
│   │   └── listas/
│   │       ├── [id].tsx              Detalle de una lista
│   │       └── editar.tsx            Crear o editar una lista
│   └── aura/
│       ├── misiones.tsx             Misiones y logros
│       ├── rangos.tsx               Rangos y requisitos
│       └── ranking.tsx              Ranking de usuarios
├── assets/                          Recursos visuales del frontend
├── tests/                           Pruebas del comportamiento del cliente
├── app.json                         Configuración de Expo
├── package.json                     Comandos y dependencias
└── .env.local                       Dirección del backend
```

**Cómo leer las rutas:**

- `(tabs)` organiza pantallas, pero no aparece en la URL: `app/(tabs)/perfil.tsx` corresponde a `/perfil`.
- `[id]` es un valor variable: `/inicio/review/761` abre la publicación con ID 761.
- `index.tsx` es la entrada de una carpeta: `app/login/index.tsx` corresponde a `/login`.
- `_layout.tsx` organiza la navegación y los componentes que envuelven a las pantallas.
- Aunque la ruta diga `review`, el detalle se usa también para posteos.

## 3. Lo que conecta las pantallas con el servidor

```text
ani-ren-app/src/
├── components.tsx                   Componentes compartidos: avatar, publicación, botones...
├── theme.ts                         Colores, tamaños y criterios visuales
├── PerfilView.tsx                   Presentación compartida de perfiles
├── WorldMap.tsx                     Dibuja el mapa y permite seleccionar países
├── map-data.ts                      Adapta datos y métricas del mapa
├── data.ts                          Tipos y datos compartidos cargados en memoria
├── publications.ts                  Tipos y utilidades de reviews/posteos
├── remote-ui.tsx                    Carga, errores, paginación y recursos de pantallas
├── useCurrentUser.ts                Acceso al usuario actual
├── useDirectory.ts                  Acceso a los perfiles cargados
├── useMissions.ts                   Acceso al progreso de misiones
├── context/
│   ├── SessionContext.tsx           Comparte la sesión con las pantallas
│   ├── RemoteContext.tsx            useQuery/usePage: consultar y cargar más datos
│   ├── PublicationsContext.tsx      Publicar, dar likes y comentar
│   ├── SocialContext.tsx            Consultar y cambiar seguimientos
│   ├── ProfilesContext.tsx          Consultar perfiles y guardar cambios propios
│   ├── ListsContext.tsx             Operaciones de listas
│   └── AppState.tsx                 Actividad personal y biblioteca
├── api/
│   ├── config.ts                    Lee EXPO_PUBLIC_API_URL
│   ├── client.ts                    Envía HTTP, token y cuerpo; controla errores/timeout
│   ├── auth.ts                      Pedidos de registro, login, sesión y perfil
│   ├── session.ts                   Restaura, inicia y cierra la sesión
│   ├── tokenStorage.ts              Guarda el token en la versión nativa
│   ├── tokenStorage.web.ts          Guarda el token en la versión web
│   ├── remote.ts                    Caché, adaptación de respuestas y actualizaciones
│   ├── media.ts                     Resuelve las rutas de imágenes del backend
│   └── country-top.ts               Utilidades para el top por país
└── location/
    ├── country.ts                   Detecta el país para consultar plataformas
    └── useViewingCountry.ts         Selección/detección del país de visualización
```

Los archivos llamados `Context` agrupan accesos y acciones para las pantallas. Varios delegan en el almacén remoto común; no son bases de datos independientes.

`data.ts` mantiene datos en memoria que llegan de la API. Ver un array de usuarios ahí no significa que esos usuarios se guarden de forma permanente en el frontend.

## 4. Árbol del backend

```text
ani-ren-backend/
├── src/
│   ├── index.ts                     Conecta Prisma, reconcilia misiones y abre el servidor
│   ├── app.ts                       Configura Express, CORS, autenticación y rutas
│   ├── config/config.ts             Lee y valida las variables de entorno
│   ├── modules/
│   │   ├── auth/                    Usuarios, sesiones y seguridad
│   │   │   ├── auth.ts              Registro/login y comprobación de sesión
│   │   │   └── security.ts          Hash de contraseñas y tokens
│   │   ├── activity/                Valoraciones y reviews
│   │   │   ├── activity.ts          Crear/editar estrellas y texto de reviews
│   │   │   └── reads.ts             Consultas de anime, actividad y publicaciones
│   │   ├── community/               Interacciones entre personas
│   │   │   ├── posts.ts             Crear/editar posteos
│   │   │   ├── social.ts            Perfiles, seguir, likes y comentarios
│   │   │   └── publication-queries.ts Consultas de publicaciones
│   │   ├── discovery/
│   │   │   ├── discovery.ts         Feed Para ti
│   │   │   ├── anime-discovery.ts   Descubrir animes no vistos
│   │   │   └── ranking.ts           Fórmulas de relevancia
│   │   ├── explore/
│   │   │   ├── explore.ts           Rutas de mapa, países y tops
│   │   │   ├── explore.service.ts   Agrupa y calcula las estadísticas
│   │   │   └── countries.ts         Códigos y nombres de países
│   │   ├── library/                 Biblioteca: vistos, pendientes y favoritos
│   │   ├── lists/                   Listas, sus animes y sus likes
│   │   ├── search/                  Búsquedas y filtros
│   │   ├── aura/                    Misiones, recompensas, puntos y rangos
│   │   ├── catalog/                 Catálogo, Jikan, extras de AniList y textos
│   │   └── streaming/               Plataformas disponibles por país y TMDB
│   └── shared/
│       ├── validation.ts            Valida lo recibido
│       ├── serializers.ts           Define cómo salen los datos hacia el frontend
│       ├── operations.ts            Evita duplicados al reintentar envíos
│       ├── pagination.ts            Divide resultados en páginas
│       ├── selection.ts             Conserva selecciones entre páginas
│       └── errors.ts                Convierte fallos en respuestas comprensibles
├── prisma/
│   ├── schema.prisma                Definición de tablas y relaciones
│   ├── migrations/                  Historial de cambios de estructura
│   └── dev.db                       Datos locales reales
├── public/avatars/                  Archivos de los avatares
├── scripts/                         Carga de datos demo y tareas de mantenimiento
├── tests/                           Pruebas con datos separados de tu base habitual
├── docs/                            Documentación técnica
├── API.md                           Referencia de rutas de la API
├── package.json                     Comandos y dependencias
└── .env                             Configuración local del servidor
```

Precisión sobre el árbol recibido: la lista de avatares `GET /api/avatars` se define actualmente en `src/app.ts`. La selección del avatar al editar el perfil se procesa en `community/social.ts`.

## 5. Patrón general de una acción

```mermaid
sequenceDiagram
    participant U as Persona
    participant P as Pantalla
    participant C as Cliente API
    participant B as Backend
    participant D as Base SQLite
    U->>P: Toca un botón
    P->>C: Pide datos o envía un cambio
    C->>B: HTTP con token de sesión
    B->>B: Comprueba sesión, permisos y datos
    B->>D: Lee o escribe con Prisma
    D-->>B: Resultado
    B-->>C: Respuesta JSON
    C-->>P: Actualiza datos compartidos
    P-->>U: Muestra el resultado o el error
```

`GET` consulta; `POST` crea; `PATCH` modifica parte de un registro; `PUT` establece un estado, como seguir; `DELETE` elimina o quita una relación.

## 6. Flujo: entrar a la app e iniciar sesión

```text
app/_layout.tsx
  → SessionContext.tsx / api/session.ts intentan restaurar la sesión
  → tokenStorage recupera el token si existe
  → GET /api/auth/me y consulta del perfil para validar/restaurar
  → app/index.tsx dirige al inicio o al login

Si ingresás usuario y contraseña:
app/login/index.tsx
  → SessionContext / api/session.ts / api/auth.ts
  → api/client.ts envía POST /api/auth/login
  → backend: auth/auth.ts
  → security.ts comprueba la contraseña contra User.passwordHash
  → crea una Session y devuelve el token
  → frontend guarda el token y carga el perfil
  → aparecen las pantallas protegidas y el inicio
```

Tablas: `User` y `Session`. El token original queda en el cliente; la base conserva su hash. Una caída de conexión y una sesión inválida son situaciones diferentes: la primera puede reintentarse; una respuesta 401 de sesión hace que el cliente la cierre.

## 7. Flujo: cargar el inicio

```text
app/(tabs)/inicio.tsx
  → usePage de RemoteContext.tsx
  → remote.ts consulta/caché → client.ts envía HTTP
  ├── Para ti: GET /api/feed?type=for-you
  │   → discovery/discovery.ts
  │   → selecciona publicaciones y conserva su orden
  │   → FeedSnapshot + FeedItem
  ├── Siguiendo: GET /api/feed?type=following
  │   → community/social.ts
  │   → consulta publicaciones de las cuentas que seguís
  └── Descubrir: GET /api/discover
      → discovery/anime-discovery.ts
      → excluye animes vistos y ordena candidatos
      → DiscoverySnapshot

Respuesta → remote.ts adapta datos → components.tsx dibuja tarjetas y contenido
```

Tablas principales: `Publication`, `User`, `RatingEntry`, `Anime`, `Follow`, likes y comentarios; las selecciones usan las tablas Snapshot correspondientes.

El estado de seguimiento del autor ya viaja con las publicaciones. Así no hace falta pedir un perfil completo por cada tarjeta. Las valoraciones agregadas pueden obtenerse mediante una consulta adicional agrupada a `/api/anime/statistics`.

## 8. Flujo: publicar una review

```mermaid
flowchart TD
    A[Escribir review y elegir estrellas] --> B[AppState / PublicationsContext]
    B --> C[POST /api/reviews]
    C --> D[activity.ts valida datos y comprueba reintentos]
    D --> E[Garantiza que el anime exista en el catálogo local]
    E --> F[Transacción en SQLite]
    F --> G[RatingEntry: estrellas, anime, fecha y país]
    F --> H[Publication: texto de la review y vínculo a las estrellas]
    F --> I[LibraryEntry: visto y valoración vigente]
    F --> J[MissionClaim si se cumplen nuevas misiones]
    F --> K[Operation: resultado para evitar duplicados]
    G --> L[Respuesta y actualización del frontend]
    H --> L
    I --> L
```

Pantalla: `app/crear/review/escribir.tsx`. El país se intenta detectar al crear actividad en móvil; se guarda el código del país, no coordenadas. En web ese paso devuelve país nulo.

Si guardás estrellas sin texto, `PublicationsContext.tsx` usa `POST /api/ratings`: crea la valoración y actualiza la biblioteca, pero no crea una publicación escrita.

La transacción mantiene juntas las escrituras de la operación: no debería quedar el texto guardado y faltar su valoración por un fallo a mitad del proceso.

## 9. Flujo: publicar un posteo

```text
app/crear/posteo.tsx
  → PublicationsContext.savePost
  → POST /api/posts
  → backend community/posts.ts
  → Publication: autor, texto, spoilers y tipo post
  → PublicationAnime: animes mencionados, si hay
  → Operation: comprobante para reconocer reintentos
  → respuesta y actualización de las consultas del frontend
```

Un posteo común no crea estrellas, vistos ni país para el mapa. Los hashtags escritos se extraen del texto; las menciones a animes se vinculan por ID.

## 10. Flujo: likes, comentarios y seguir

| Acción | Desde el frontend | Pedido al backend | Datos principales |
|---|---|---|---|
| Dar o quitar like | `PublicationsContext.tsx` | `PUT/DELETE /api/publications/:id/like` | `PublicationLike` |
| Leer comentarios | Detalle `inicio/review/[id].tsx` | `GET /api/publications/:id/comments` | `Comment`, autor y cantidad de respuestas |
| Comentar | `PublicationsContext.addComment` | `POST /api/publications/:id/comments` | `Comment` y comprobante de operación |
| Responder | Mismo flujo, enviando `parentId` | Mismo POST | `Comment` relacionado con otro comentario |
| Seguir/dejar de seguir | `SocialContext.tsx` o acceso desde `AppState.tsx` | `PUT/DELETE /api/me/following/:userId` | `Follow` |

Esas rutas están en `community/social.ts`. Los contadores se calculan desde las relaciones. El frontend actualiza el estado mostrado después de la respuesta.

## 11. Flujo: el mapa

```text
app/explorar/mapa/index.tsx
  → GET /api/explore/map?metric=...&period=all
  → explore/explore.ts interpreta los filtros
  → explore.service.ts consulta RatingEntry
  → agrupa valoraciones por countryCode
  → calcula cantidad de registros, reviews, promedios e intensidad
  → devuelve resultados por país
  → map-data.ts adapta los datos
  → WorldMap.tsx dibuja colores y selección

Al elegir/ver un país:
  → /api/explore/countries/:country
  → /api/explore/countries/:country/reviews cuando se piden sus reviews
```

**Aclaración:** el backend acepta períodos de 7 días, 30 días o todo el historial, pero la pantalla principal del mapa revisada envía `period: 'all'`. No hay que confundir una capacidad de la API con un filtro que el usuario esté eligiendo en esa pantalla.

El país pertenece a la valoración; el perfil no tiene país fijo. Los posteos y likes no agregan estrellas al mapa. El promedio global usa votos vigentes; los cálculos regionales usan las valoraciones registradas en ese país dentro del período consultado.

## 12. Otros recorridos

| Función | Pantalla o componente | Backend | Tablas/datos |
|---|---|---|---|
| Editar perfil | `perfil/editar.tsx` → `ProfilesContext` | `PATCH /api/me/profile`, `social.ts` | `User`, referencia a `Avatar` |
| Elegir avatar | Selector en editar perfil | `GET /api/avatars` en `app.ts` | `Avatar`; imagen en `public/avatars` |
| Biblioteca | `perfil/biblioteca.tsx`, `AppState.tsx` | `library/` | `LibraryEntry`, `RatingEntry`, `Anime` |
| Listas | `perfil/listas/`, `ListsContext.tsx` | `lists/lists.ts` | `AnimeList`, `ListItem`, `ListLike` |
| Buscar | `explorar/busqueda.tsx` | `search/search.ts` | Depende de la categoría; catálogo local/proveedor según consulta |
| Ficha de anime | `explorar/anime/[id].tsx` | `activity/reads.ts`, `catalog/`, `streaming/` | `Anime`, valoraciones, reviews y datos de proveedores |
| Aura y misiones | `(tabs)/aura.tsx`, `aura/`, `useMissions.ts` | `aura.ts`, `aura.service.ts`, `aura.rules.ts` | Actividad del usuario y `MissionClaim` |

## 13. Dónde buscar cuando querés cambiar algo

| Lo que querés cambiar | Primer lugar que mirar |
|---|---|
| Aspecto de una publicación en varias pantallas | `src/components.tsx` |
| Colores y tamaños compartidos | `src/theme.ts` |
| Campos y botones de una pantalla | Su archivo en `app/` |
| Quién puede acceder a una pantalla | `app/_layout.tsx` |
| Dirección del servidor | `.env.local` → `src/api/config.ts` |
| Error al enviar pedidos | `src/api/client.ts` y respuesta del backend |
| Datos viejos o refrescos excesivos | `src/api/remote.ts` y `RemoteContext.tsx` |
| Reglas de creación de reviews | Backend `modules/activity/activity.ts` y `shared/validation.ts` |
| Qué recomienda Para ti | Backend `modules/discovery/` |
| Cómo se calcula el mapa | Backend `modules/explore/explore.service.ts` |
| Forma de los datos devueltos | Backend `shared/serializers.ts` |
| Nuevas columnas o relaciones | Backend `prisma/schema.prisma` y una migración |
| Datos de prueba | Backend `scripts/seed-*.ts` y `scripts/demo/` |

## 14. Orden sugerido para leer el código

1. `app/(tabs)/inicio.tsx`: una pantalla real y los pedidos que hace.
2. `src/components.tsx`: cómo se representa una publicación.
3. `src/context/RemoteContext.tsx`: cómo una pantalla obtiene datos y carga más páginas.
4. `src/api/client.ts`: cómo sale el pedido HTTP.
5. Backend `src/app.ts`: cómo se recibe y distribuye ese pedido.
6. Backend `src/modules/discovery/discovery.ts`: quién resuelve Para ti.
7. Backend `src/shared/serializers.ts`: qué respuesta recibe la app.
8. Backend `prisma/schema.prisma`: dónde están guardados los datos usados en ese recorrido.

Después repetí ese mismo camino con una acción de escritura, como crear una review. Así ves tanto la lectura de datos como su guardado.
