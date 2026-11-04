# Ani-Ren: mapa de flujos frontend → backend → base de datos → frontend

Fecha: 4 de noviembre de 2026. Revisión del código local de `ani-ren-app` y `ani-ren-backend`, ambos en la rama `main`.

## 1. Alcance y criterio de lectura

Este documento describe los flujos implementados en las pantallas, la capa HTTP, las rutas Express, los servicios y el esquema Prisma actuales. Distingue lo que usa la interfaz de lo que existe solamente en la API y de lo que todavía es una simulación local.

El mapa inicial se hizo por análisis estático: permite seguir las llamadas y sus efectos, pero no acredita que todos los recorridos funcionen en un dispositivo o con los proveedores disponibles. No se consultó ni modificó la base de desarrollo ni se inspeccionaron secretos de `.env`.

Verificación posterior al retirar únicamente las consultas de personajes/voces: se instalaron las dependencias fijadas en ambos lockfiles; pasaron typecheck de ambos proyectos, las 36 pruebas frontend y 15 pruebas backend de AniList/streaming/localización. Las pruebas HTTP usan bases aisladas. ESLint de la ficha terminó sin errores y con un aviso previo por el import no utilizado `SvgUri`. No se ejecutó QA visual/en teléfono ni consultas externas reales para este ajuste.

Corrección posterior del guardado: las mutaciones confirmadas ya no solicitan estadísticas auxiliares antes de resolverse. Pasaron las 37 pruebas frontend, typecheck, ESLint del módulo remoto y `tests/remote.integration.cjs` con HTTP/SQLite aislados, incluyendo estadísticas caídas después de guardar una review y recuperación de la consulta sin reenviar el guardado.

Corrección posterior de mapa/tops: selección de un voto vigente por usuario/anime antes de filtrar país/período. Pasaron typecheck y las 84 pruebas de backend, incluida regresión de valoraciones repetidas, cambios de país, país desconocido, edición de estrellas histórica y conservación del historial. También pasó nuevamente la integración frontend/backend con base aislada.

El frontend **consume una API real**. Se consolidó la documentación y se retiraron los planes y resúmenes anteriores que describían una app sin API o una integración aún pendiente. La configuración efectiva en ejecución, los datos existentes y la disponibilidad actual de servicios externos quedan fuera de esta verificación. Las URLs de proveedores que aparecen aquí son las declaradas por el código, no una certificación de su disponibilidad.

## 2. Arquitectura real

```mermaid
flowchart TD
  U[Acción del usuario o montaje de pantalla] --> P[Pantallas Expo Router / React Native]
  P --> H[Hooks y contextos de sesión y dominio]
  H --> R[RemoteStore: caché, adaptación y mutaciones]
  H --> S[Session: autenticación y perfil]
  R --> C[ApiClient: fetch HTTP y JSON]
  S --> C
  C --> E[Express: CORS, JSON, sesión y límites]
  E --> M[Rutas, validación Zod y reglas de negocio]
  M --> PR[Prisma]
  PR <--> DB[(SQLite)]
  M <--> CAT[Catálogo Tenrai: formato Jikan / IDs MAL]
  M <--> AL[AniList: identidad y enlaces]
  M <--> TM[TMDB opcional: sinopsis y streaming regional]
  M --> DTO[Serializadores y respuesta JSON]
  DTO --> C
  C --> R
  R --> ST[Entidades en memoria y notificación React]
  ST --> P
```

El frontend nunca consulta SQLite directamente. Los proveedores de catálogo son llamados por el backend. Las imágenes son otra vía: `Image` recibe una URL y el dispositivo/navegador descarga el recurso desde su servidor; no necesariamente pasa por `/api`. Los avatares del catálogo se sirven en `/media/avatars`.

### Responsabilidades y archivos

Las rutas de backend siguientes son relativas al repositorio hermano `../ani-ren-backend`.

| Capa | Archivo o carpeta | Responsabilidad |
| --- | --- | --- |
| Navegación | `app/_layout.tsx`, `app/index.tsx` | Proveedores, restauración, rutas protegidas y entrada a login/inicio |
| Sesión React | `src/context/SessionContext.tsx` | Suscripción, restauración y remontaje al cambiar generación de sesión |
| Sesión y credenciales | `src/api/session.ts`, `auth.ts`, `tokenStorage*.ts` | Login, registro, logout, perfil y almacenamiento del token |
| Transporte | `src/api/client.ts`, `config.ts` | URL base, Bearer, JSON, cancelación, timeout y errores |
| Estado remoto | `src/api/remote.ts` | Caché, peticiones en curso, ingestión de entidades, claves de operación e invalidación |
| Lecturas React | `src/context/RemoteContext.tsx`, `src/remote-ui.tsx` | `useQuery`, `usePage`, `withResources`, carga/error/reintento |
| Adaptadores de dominio | `src/context/{AppState,PublicationsContext,ListsContext,ProfilesContext,SocialContext}.tsx` | Convertir acciones de la UI en llamadas API; varios providers son envoltorios de compatibilidad |
| Entidades frontend | `src/data.ts` | Arrays compartidos inicialmente vacíos; no son una base persistente |
| Arranque del servidor | `src/index.ts`, `src/config/config.ts` | Prisma, configuración, reconciliación de misiones y escucha HTTP |
| Entrada HTTP | `src/app.ts` | Middleware y montaje de routers |
| Funciones de negocio | `src/modules/` | Auth, actividad, catálogo, comunidad, listas, biblioteca, búsqueda, descubrimiento, Aura y explorar |
| Infraestructura compartida | `src/shared/` | Errores, validación, serializadores, paginación, snapshots e idempotencia |
| Persistencia | `prisma/schema.prisma`, `prisma/migrations/` | Tablas, relaciones, índices e historia del esquema SQLite |

## 3. Qué ocurre en una petición de lectura

1. Se monta una pantalla o cambia un filtro. La pantalla usa `useQuery`, `usePage` o un envoltorio `withResources`.
2. El hook calcula la identidad de consulta con ruta, filtros y revisión del estado remoto.
3. `store.load()` busca una respuesta en caché. Si está, puede no haber HTTP. Si ya hay una petición idéntica en curso para esa revisión, comparte su promesa.
4. Cuando necesita red, `request()` llama al cliente de sesión y después a `ApiClient`.
5. El cliente arma `EXPO_PUBLIC_API_URL + ruta + query`, con `Accept: application/json` y `Authorization: Bearer …`. La URL base debe terminar en `/api`.
6. Express aplica headers, CORS y parseo JSON. Las rutas de negocio pasan por `requireSession`: calcula el hash del token y busca una `Session` vigente en SQLite. Después aplica el límite por cuenta.
7. El router valida parámetros y filtros con Zod y ejecuta las consultas Prisma, las reglas y, si corresponde, consultas externas.
8. El backend arma un DTO: por ejemplo, los IDs numéricos de publicaciones se vuelven strings y las fechas se envían en ISO. El serializador JSON global traduce nombres de géneros y limpia el texto de sinopsis.
9. `ApiClient` interpreta el JSON; si HTTP no fue exitoso, arroja `ApiError`. Una respuesta 204 se resuelve sin cuerpo.
10. Para respuestas del `RemoteStore`, antes de publicarlas, se buscan animes sin promedio propio. Se consulta `/anime/statistics?ids=…` en lotes de hasta 100 y se agregan sus estadísticas.
11. `ingest()` recorre la respuesta y actualiza animes, usuarios, publicaciones y listas en memoria. También conserva DTO originales para acciones como dar/quitar like.
12. El store notifica mediante `useSyncExternalStore`. El hook deja `loading=false` y expone `data` o `items`; React vuelve a renderizar las tarjetas y textos.

**Una acción de pantalla no equivale necesariamente a una sola petición.** Puede no salir de caché, pedir varios recursos o agregar consultas de estadísticas. Además, cada solicitud protegida requiere su propia lectura de sesión en SQLite.

`withResources` carga sus recursos en paralelo antes del primer render de la pantalla interior. Los hooks de esa pantalla suelen reutilizar la caché. Carga, error y reintento se muestran con `EmptyState` y `QueryFooter`.

## 4. Qué ocurre al guardar o modificar

1. La pantalla conserva un borrador local y valida lo básico. El estado `saving/pending` evita algunos dobles envíos.
2. Un contexto transforma el borrador y llama a `store.mutate()` o `store.action()`. Editar perfil usa una vía especial, explicada más abajo.
3. Para los POST de dominio, `mutate()` genera una `Idempotency-Key` por combinación de ruta, método y cuerpo. La conserva ante un fallo para reintentar el mismo envío dentro de esa instancia del store.
4. `ApiClient` serializa el cuerpo a JSON. No tiene reintentos automáticos.
5. El backend verifica sesión, valida datos y autoría cuando corresponde. Los animes que faltan se resuelven antes de abrir la transacción principal.
6. Los POST idempotentes buscan `Operation`: misma cuenta, clave y huella del contenido devuelven la respuesta original; misma clave con contenido diferente da 409.
7. La transacción confirma las escrituras del dominio junto con `Operation`. Si falla, revierte esas escrituras. La hidratación previa de `Anime` está fuera de esa transacción y puede permanecer aunque falle el guardado principal.
8. El backend responde. El frontend adapta e ingiere el resultado sin pedir estadísticas adicionales como parte de la mutación. Una escritura confirmada se resuelve independientemente de las consultas posteriores.
9. En éxito, `mutate()` limpia la caché y aumenta la revisión. Los hooks montados vuelven a consultar. Las entidades ya cargadas no se vacían en cada mutación.
10. La pantalla muestra confirmación, cierra un diálogo o navega al detalle. En error conserva el borrador o muestra el aviso correspondiente.

Los likes de publicaciones tienen una excepción: invalidan consultas generales, pero no incrementan la revisión de páginas de `/feed` y `/discover`, para conservar la selección visible. Su contador se actualiza con la respuesta de la acción.

`action()` evita acciones simultáneas sobre la misma ruta, muestra un error global y devuelve `undefined` ante fallo. `mutate()` propaga el error para que lo maneje la pantalla.

## 5. Base de datos: qué representa cada tabla

Fuente: `ani-ren-backend/prisma/schema.prisma`. El proveedor es SQLite; el valor por defecto declarado es `file:./dev.db`.

| Tabla/modelo | Qué guarda | Relaciones principales |
| --- | --- | --- |
| `User` | Cuenta, handle normalizado único, hash de contraseña, nombre, bio y avatar | Todas las actividades pertenecen a una cuenta |
| `Avatar` | Catálogo de avatares y rutas de imagen, estado activo y orden | `User.avatarId` |
| `Session` | Hash del token, usuario y vencimiento | Muchas sesiones por cuenta |
| `Anime` | Metadatos del catálogo e instante de actualización | Identidad `mal:ID`; no agrupa temporadas |
| `LibraryEntry` | Visto, watchlist, posición favorita y voto vigente | Una fila única por usuario/anime; apunta a `RatingEntry` |
| `RatingEntry` | Una valoración histórica, estrellas, fecha de visto, rewatch y país opcional | Usuario, anime, publicación opcional y referencia de voto vigente |
| `Publication` | Review o posteo, texto, título, spoiler y fechas | Una review se vincula a una valoración; un posteo puede tener menciones |
| `PublicationAnime` | Menciones explícitas y orden de animes en un posteo | Publicación/anime únicos; posición única por publicación |
| `PublicationLike` | Like de una persona a una publicación | Clave compuesta usuario/publicación |
| `Comment` | Comentario, autor y fecha; `parentId` para respuestas | Publicación y comentario principal opcional |
| `Follow` | Relación dirigida de seguimiento | Par seguidor/seguido único; amigos = seguimiento recíproco |
| `AnimeList` | Título, descripción, autor y si tiene orden | Items y likes propios |
| `ListItem` | Anime y posición en una lista | Anime único y posición única dentro de la lista |
| `ListLike` | Like de lista | Independiente de los likes de publicaciones |
| `Operation` | Clave, huella y respuesta original de un POST | Clave única por usuario |
| `MissionClaim` | Recompensa otorgada, puntos, versión de regla y fecha | Un registro por usuario/misión |
| `FeedSnapshot` | Selección activa de Para ti y vencimiento | Una selección por cuenta |
| `FeedItem` | Publicación, posición, score y razones dentro de Para ti | Snapshot/publicación |
| `DiscoverySnapshot` | Orden estable de IDs de anime de Descubrir | Una selección por cuenta |
| `QuerySnapshot` | Resultado JSON estable de consultas calculadas | Usuario, ámbito/filtros y vencimiento |

```mermaid
erDiagram
  User ||--o{ Session : tiene
  Avatar o|--o{ User : identifica
  User ||--o{ LibraryEntry : organiza
  Anime ||--o{ LibraryEntry : integra
  User ||--o{ RatingEntry : valora
  Anime ||--o{ RatingEntry : recibe
  RatingEntry o|--o{ LibraryEntry : voto_vigente
  RatingEntry o|--o| Publication : review
  User ||--o{ Publication : publica
  Publication ||--o{ PublicationAnime : menciona
  Anime ||--o{ PublicationAnime : referido
  Publication ||--o{ PublicationLike : recibe
  Publication ||--o{ Comment : contiene
  Comment o|--o{ Comment : respuestas
  User ||--o{ Follow : seguidor
  User ||--o{ Follow : seguido
  User ||--o{ AnimeList : crea
  AnimeList ||--o{ ListItem : contiene
  Anime ||--o{ ListItem : incluido
  AnimeList ||--o{ ListLike : recibe
  User ||--o{ MissionClaim : obtiene
  User ||--o{ Operation : registra
```

Este diagrama muestra las relaciones centrales; las tablas de snapshots y las relaciones de autoría de likes/comentarios se detallan en la tabla anterior.

## 6. Inventario de flujos de usuario

Todas las rutas HTTP de esta sección llevan el prefijo `/api`, salvo los recursos de imágenes. La columna de base enumera las tablas de negocio; en rutas protegidas se suma siempre `Session`.

### F01. Abrir la app y restaurar sesión

- **Entrada:** `app/_layout.tsx` → `SessionProvider` → `session.restore()`.
- **Ida:** leer token; si existe, `GET /auth/me` y luego `GET /users/:id` para obtener perfil completo.
- **Backend/base:** `requireSession` lee `Session`; auth devuelve `User`; social calcula biblioteca, publicaciones, relaciones, favoritos y Aura.
- **Vuelta:** se publica el usuario, aumenta `generation`, se remonta el árbol remoto y se limpian sus entidades. `AccountSync` consulta el perfil; `app/index.tsx` redirige a `/inicio` o `/login`.
- **Persistencia:** nativo usa Expo SecureStore; web usa `sessionStorage` de la pestaña. El código actual no usa AsyncStorage para la sesión.
- **Fallo:** 401 elimina la sesión local; fallo de red durante restauración muestra error con reintento. No se habilitan pantallas autenticadas sin un perfil restaurado.

### F02. Crear cuenta

- **Pantalla:** `app/login/crear-cuenta.tsx`.
- **Ida:** validar handle, contraseña y confirmación local → `register()` → `POST /auth/register` con `{handle,password}`.
- **Backend/base:** valida Zod, normaliza handle, calcula hash scrypt con sal y crea `User`.
- **Vuelta:** 201 `{user}`; se muestra éxito y vuelve al login a los tres segundos. Registrar no abre sesión automáticamente.
- **Fallo:** handle duplicado produce 409; validación produce 400; límite de intentos produce 429.

### F03. Iniciar sesión

- **Pantalla:** `app/login/index.tsx` → `signIn()`.
- **Ida:** `POST /auth/login`; luego `GET /users/:id` con el token obtenido.
- **Backend/base:** busca `User.normalizedHandle`, verifica scrypt; en transacción elimina sesiones vencidas de esa cuenta y crea una `Session`. Guarda hash SHA-256 del token, no el token original.
- **Vuelta:** `{user,token,expiresAt}`; el frontend carga perfil, guarda token y publica sesión. Si falla cargar/guardar ese perfil intenta revocar la nueva sesión antes de devolver error.
- **Resultado:** rutas privadas disponibles; el feed se carga mediante su propio flujo.

### F04. Cerrar sesión o recibir un 401

- **Entrada:** cerrar sesión desde perfil → `POST /auth/logout`.
- **Base:** elimina la `Session` del token actual; otras sesiones de la cuenta permanecen.
- **Vuelta:** 204; borra token, usuario y remonta el estado remoto. La navegación protegida vuelve a login.
- **Fallo:** un fallo de red en logout mantiene la sesión local y muestra error; un 401 se acepta como sesión ya cerrada. Cualquier petición protegida con 401 puede limpiar la sesión local si todavía corresponde al token que inició esa petición.

### F05. Inicio: Para ti

- **Pantalla:** `app/(tabs)/inicio.tsx` → `usePage('/feed',{type:'for-you'})`.
- **Backend:** `discovery.ts` excluye publicaciones propias y de cuentas seguidas. Puntúa el conjunto elegible con watchlist, géneros de favoritos/watchlist y hashtags asociados a likes; alterna autores cuando es posible.
- **Base:** lee `LibraryEntry`, `Anime`, `PublicationLike`, `Publication`, `PublicationAnime` y `Follow`; crea `FeedSnapshot` y `FeedItem` con orden y razones por 20 minutos.
- **Vuelta:** página de publicaciones con `recommendation`, cursor y vencimiento; se adaptan autores/animes/publicaciones y se dibujan `PublicationCard`.
- **Páginas siguientes:** leen el mismo snapshot y vuelven a aplicar exclusiones; no recalculan el ranking entero por página. Una nueva primera página renueva la selección del usuario.

### F06. Inicio: Siguiendo

- **Ida:** `GET /feed?type=following`.
- **Backend/base:** `social.ts` filtra `Publication` por autores seguidos en `Follow`, ordena por ID descendente y agrega autores, animes, likes y número de comentarios.
- **Vuelta:** `{items,total,nextCursor}`; tarjetas de publicaciones. Sin seguimientos/publicaciones, puede estar vacío.

### F07. Inicio: Descubrir anime

- **Ida:** `GET /discover`.
- **Backend/base:** usa solamente `Anime` ya guardados; excluye vistos mediante `LibraryEntry`; ordena con votos vigentes e interacción reciente y guarda IDs en `DiscoverySnapshot` por 20 minutos.
- **Regla:** ventana de señales de 14 días; desempate determinista diario. La popularidad aquí no es la afinidad personal de Para ti.
- **Vuelta:** una tarjeta por anime, sus estadísticas, estado watchlist y hasta dos reviews de autores distintos. La UI puede abrir el anime o usar las acciones de biblioteca/publicación.

### F08. Abrir Explorar

- **Pantalla:** `app/(tabs)/explorar.tsx` → `GET /explore`.
- **Backend/base:** reúne géneros guardados e iniciales y temporadas del año UTC del servidor; calcula cuatro animes en tendencia con eventos de valoración de la última semana.
- **Vuelta:** `{genres,seasons,trending,source,period}`; el store actualiza catálogos de filtros y la pantalla dibuja accesos y tarjetas.
- **Importante:** no descarga todo el catálogo externo para construir esta portada.

### F09. Buscar anime o seleccionar uno en un formulario

- **Entradas:** búsqueda, Crear, posteos, listas, favoritos y selector de anime del mapa. Los selectores usan `useAnimeSearch` con debounce de 300 ms.
- **Ida:** `GET /search?type=anime&q=…&page=…`, con géneros, temporada y año opcionales.
- **Backend:** `search.ts` llama a `catalog.search()` o `catalog.browse()`; `JikanCatalog` usa por defecto la URL Tenrai configurada y valida la respuesta externa.
- **Base:** hace upsert de los metadatos de cada resultado en `Anime`. Buscar no crea vistos ni valoraciones.
- **Vuelta:** `{type:'anime',source:'catalog',items,nextPage}`; el frontend agrega promedios propios mediante `/anime/statistics` cuando faltan, adapta las entidades y muestra resultados.
- **Filtros:** algunos se aplican localmente sobre cada página del proveedor. Puede haber una página vacía con `nextPage`; no significa necesariamente fin de resultados.

### F10. Buscar usuarios, publicaciones y listas

- **Pantalla:** `app/explorar/busqueda.tsx` → `GET /search?type=users|publications|lists&q=…`.
- **Backend/base:** búsqueda local sobre `User`, `Publication`/menciones/anime o `AnimeList`/items. Normaliza mayúsculas y tildes; hashtags se comparan como etiquetas exactas. Los filtros de anime no se admiten para usuarios.
- **Vuelta:** `{type,items,total,nextCursor}`; se adaptan las entidades y la pantalla selecciona tarjeta por categoría.
- **Límite de diseño:** para normalizar textos, parte de la selección recorre colecciones completas en memoria del servidor y después hidrata la página. No es todavía un buscador indexado para gran escala.

### F11. Abrir la ficha de anime

- **Pantalla:** `app/explorar/anime/[id].tsx`.
- **Carga inicial obligatoria:** `withResources` pide `GET /anime/:id`, `GET /me/anime/:id/activity` y `GET /lists?userId=…`.
- **Detalle:** `animeDetail()` busca `Anime`. Si falta o tiene más de 24 horas, consulta catálogo y hace upsert; si hay copia y el proveedor falla con error de servidor, puede devolverla con `metadataStale:true`.
- **Base estadística:** agrega `RatingEntry` vigentes, historial, `Publication` de review, `LibraryEntry.watched` y distribución de estrellas. La sinopsis española se intenta en paralelo mediante AniList/TMDB cuando TMDB está configurado; si falla, puede volver `null`.
- **Actividad:** lee historial de valoraciones, voto vigente, banderas de biblioteca y listas que contienen el anime.
- **Cargas adicionales:** `GET /publications?animeId=…&kind=review` y streaming por país. Estas secciones tienen sus propios estados de consulta.
- **Vuelta:** ficha con metadatos, puntuación propia de Ani-Ren, distribución, acciones de biblioteca, reviews y enlaces. No consulta personajes ni voces.
- **Pendiente de fidelidad:** la UI fija `TV` y `Finalizado` en parte de la ficha; esos textos no proceden de una respuesta de estado/formato del servidor.

### F12. Consulta de personajes y voces retirada

- La ficha ya no envía `GET /anime/:id/extras` para reparto ni calcula `cast`.
- `AniListExtras` conserva identidad y enlaces usados por streaming y sinopsis, pero su consulta GraphQL ya no pide `characters` ni `voiceActors`.
- El endpoint `/extras` y su forma de respuesta se conservan por compatibilidad: `characters: []`, `nextPage: null`; no descarga datos de reparto.
- Estos datos nunca se persistieron en SQLite. Antes estaban en la respuesta y la caché en memoria de una hora del backend; reiniciar el servidor vacía esa caché. No requiere migración ni limpieza de base.

### F13. País y opciones para ver anime

- **Entrada:** ficha → `useViewingCountry` → país manual en web o detección nativa con permisos y geocodificación inversa. El helper nativo tiene caché de diez minutos y espera limitada a doce segundos.
- **Ida:** `GET /anime/:id/streaming?country=AR` u otro código; sin país pide enlaces generales.
- **Backend:** obtiene identidad/enlaces desde AniList. Si hay país y TMDB configurado, busca coincidencia por título, año, formato y animación; exige una única coincidencia antes de consultar proveedores regionales.
- **Base:** no guarda disponibilidad ni coordenadas. Solo autentica la solicitud.
- **Vuelta:** `status` regional, sin datos, general o no disponible, junto con enlaces y mensaje. En fallo regional puede volver a enlaces generales; no interpreta un fallo como prueba de indisponibilidad.
- **Acción final:** `Linking.openURL()` abre el enlace fuera del flujo de datos de Ani-Ren. Los enlaces regionales retornados por este adaptador apuntan a TMDB.

### F14. Marcar visto, watchlist y quitar de biblioteca

- **Entradas:** ficha y biblioteca → `useAppState().updateActivity()` → `useActivities().updateCollection()`.
- **Ida:** `PATCH /me/library/:animeId` con `{watched}` y/o `{watchlist}`.
- **Backend/base:** `ensureAnime()` obtiene metadatos si faltan; hace upsert de `LibraryEntry`. Al marcar visto otorga misiones completadas dentro de la misma transacción.
- **Vuelta:** banderas confirmadas; invalida caché y recarga consultas montadas para pintar el estado.
- **Regla:** marcar visto no crea automáticamente un `RatingEntry`. Quitar visto no elimina historial, voto vigente ni recompensas ya otorgadas.

### F15. Favoritos: agregar, quitar y reordenar

- **Entradas:** ficha, biblioteca o Editar perfil → `PUT /me/favorites` con el array completo `animeIds`.
- **Backend/base:** admite hasta cuatro IDs únicos; garantiza `Anime`, limpia posiciones favoritas previas y reasigna posiciones mediante upsert de `LibraryEntry`, dentro de una transacción.
- **Vuelta:** `{items,total}` ordenados. En mutaciones del store se invalidan consultas; el perfil consultado devuelve el nuevo orden.
- **Regla:** favorito es una posición en biblioteca, no un `PublicationLike`; tampoco implica visto.

### F16. Registrar solamente estrellas

- **Pantalla:** `app/crear/review/escribir.tsx`, con la parte de review cerrada y sin texto.
- **Ida:** `saveActivity()` → `saveReview()` → `POST /ratings` con anime, estrellas, fecha y país opcional.
- **Backend/base:** crea `RatingEntry`; hace upsert de `LibraryEntry` con `watched=true` y `currentRatingId`; otorga misiones y guarda `Operation`, todo en la transacción principal.
- **Vuelta:** 201 `{rating}`; no existe publicación nueva. La pantalla vuelve a la ficha del anime, que consulta estadísticas y actividad actualizadas.

### F17. Crear una review

- **Pantalla:** el mismo editor, con texto. Valida estrellas, fecha y mínimo de texto.
- **País:** en nativo pide ubicación y la convierte a código de país; en web manda `null`. Esta implementación es distinta del helper de streaming y no tiene su mismo timeout explícito. Reutiliza el país del borrador al reintentar el mismo contenido.
- **Ida:** `POST /reviews` con `{animeId,rating,watchedOn,title,text,spoiler,countryCode}` e `Idempotency-Key`.
- **Backend/base:** garantiza anime y crea `RatingEntry` + `Publication` de review + `LibraryEntry` visto/voto vigente + misiones + `Operation`.
- **Vuelta:** 201 `{publication}` con autor, anime, estrellas, interacciones y fechas; ingestión e invalidación; navega a `/inicio/review/[id]`, cuyo detalle vuelve a consultar la publicación.
- **Impacto posterior:** puede cambiar promedio, biblioteca, historial, Aura, Para ti/Descubrir, tops y mapa. Las pantallas no montadas lo consultarán cuando se abran.

```mermaid
sequenceDiagram
  participant UI as Editor de review
  participant CT as PublicationsContext / RemoteStore
  participant API as ApiClient
  participant EX as Express / activityRouter
  participant DB as Prisma / SQLite
  participant CAT as Catálogo externo
  UI->>CT: saveActivity(borrador)
  CT->>API: POST /reviews + clave del envío
  API->>EX: JSON + Bearer + Idempotency-Key
  EX->>DB: validar Session y buscar Operation
  opt Anime todavía no guardado
    EX->>CAT: consultar metadatos
    CAT-->>EX: anime normalizado
    EX->>DB: upsert Anime
  end
  EX->>DB: transacción: RatingEntry, Publication, LibraryEntry, MissionClaim, Operation
  DB-->>EX: confirmación
  EX-->>API: 201 con publication DTO
  API-->>CT: respuesta JSON
  CT-->>UI: entidades actualizadas y mutación resuelta
  UI->>UI: navegar al detalle
  UI->>API: GET /publications/:id y comentarios por hooks/store
  Note over UI,API: Las lecturas posteriores hidratan estadísticas; sus errores no cambian el éxito del guardado
```

### F18. Editar review y voto vigente

- **Carga:** `GET /publications/:id`; el editor toma texto, fecha y estrellas existentes.
- **Ida:** `PATCH /reviews/:id`. Este ID es el de `Publication`, no el de `RatingEntry`.
- **Backend/base:** verifica que sea review propia; actualiza texto/publicación y campos de valoración con `updatedAt`. Si cambian las estrellas, apunta el voto vigente de `LibraryEntry` a esa valoración.
- **Regla:** editar solamente texto/fecha o reenviar las mismas estrellas no desplaza el voto vigente a una review histórica. Se conserva `createdAt`.
- **Vuelta:** publicación actualizada, invalidación y navegación al detalle.
- **API adicional:** `PATCH /ratings/:id` edita valoraciones sin publicación usando el ID de valoración. Existe en backend, pero el contexto de frontend actual no ofrece una llamada dedicada a ese endpoint.

### F19. Crear o editar un posteo

- **Pantalla:** `app/crear/posteo.tsx`; al editar precarga `GET /publications/:id`. El buscador de menciones sigue F09.
- **Ida:** `POST /posts` o `PATCH /posts/:id` con texto, spoiler e IDs explícitos de anime.
- **Backend/base:** valida texto y hasta diez animes únicos, garantiza los metadatos, crea/edita `Publication(kind='post')` y sus `PublicationAnime` ordenados. POST incluye `Operation`.
- **Vuelta:** `{publication}`; guarda en memoria y navega al detalle común de publicación.
- **Regla:** no crea valoración, visto ni voto; los hashtags se extraen del texto al serializar, no tienen una tabla propia.

### F20. Abrir publicación, dar like y comentar/responder

- **Detalle:** `app/inicio/review/[id].tsx` sirve tanto reviews como posteos. Pide `GET /publications/:id` y `GET /publications/:id/comments`.
- **Likes:** `PUT /publications/:id/like` o `DELETE` según `likedByMe`; upsert/delete de `PublicationLike` y conteo en transacción; devuelve `{publicationId,likedByMe,likeCount}`. UI actualiza el estado y contador.
- **Comentario:** `POST /publications/:id/comments` con `{text,parentId?}` y clave de operación; crea `Comment` + `Operation`; invalida y consulta comentarios nuevamente.
- **Respuestas:** al expandir un comentario principal, `GET …/comments?parentId=…`; el backend admite respuestas a comentarios principales de esa publicación, no anidación arbitraria.
- **Vuelta:** lista de comentarios con autor, fecha y `replyCount`. `usePage` conserva items de la misma consulta mientras refresca para mantener hilos abiertos.

### F21. Eliminar una publicación propia

- **Entrada:** diálogo en detalle → `DELETE /publications/:id`.
- **Backend/base:** comprueba autor, elimina `Publication` y por cascada menciones, likes, comentarios y vínculos de feed. Limpia todos los `QuerySnapshot` para que páginas guardadas no reintroduzcan el DTO eliminado.
- **Regla:** eliminar una review no elimina su `RatingEntry`, el voto vigente ni el visto.
- **Vuelta:** `{deletedPublicationId}`; el store elimina la publicación de sus entidades, invalida y navega a Inicio.

### F22. Abrir perfil propio o de otra cuenta

- **Entradas:** `app/(tabs)/perfil.tsx` y `app/perfil/usuario/[id].tsx` → `src/PerfilView.tsx`.
- **Peticiones:** perfil `GET /users/:id`; biblioteca de vistos con `limit=1`; listas por autor; reviews destacadas con `limit=2`; publicaciones según pestaña reviews/posts/likes.
- **Backend/base:** agrega `User`, `LibraryEntry`/`Anime`, `Publication`, `Follow`, `MissionClaim` y listas. Devuelve relaciones respecto del visitante, estadísticas, favoritos, puntos y rango.
- **Vuelta:** cabecera, contadores, favorito ordenado, último anime visto y secciones de publicaciones/listas. El nombre `publicProfile` del componente no equivale a acceso anónimo de API: se exige sesión.

### F23. Editar perfil y elegir avatar

- **Pantalla:** `app/perfil/editar.tsx`; borrador local de nombre, bio, avatar y favoritos. El handle no se edita.
- **Avatar:** abrir selector → `GET /avatars` → lee `Avatar.active=true`; la imagen se obtiene desde su URL, resuelta con `mediaUrl()` cuando es relativa.
- **Guardar:** primero `PATCH /me/profile`, luego recarga forzada `GET /users/:id` y finalmente `PUT /me/favorites`.
- **Backend/base:** valida avatar del catálogo y actualiza `User.avatarId/avatarUrl`, nombre y bio en transacción. Favoritos siguen una segunda transacción separada sobre `LibraryEntry`.
- **Vuelta:** actualiza sesión/perfil y muestra diálogo de guardado si termina la secuencia completa.
- **Límite:** el guardado conjunto no es atómico entre perfil y favoritos; si falla el último paso, el perfil puede haber quedado guardado aunque se muestre error.

### F24. Seguir, dejar de seguir y abrir comunidad

- **Acción:** consulta perfil actualizado y envía `PUT /me/following/:userId` o `DELETE`.
- **Backend/base:** impide auto-seguimiento, exige usuario existente y hace upsert/delete de `Follow`. Consulta la relación inversa para determinar amistad.
- **Vuelta:** `{userId,isFollowing,followsMe,isFriend}`; actualiza estado y recarga consultas por revisión.
- **Comunidad:** `app/perfil/comunidad.tsx` pide perfil y `GET /users/:id/followers|following|friends` con paginación; muestra cuentas y botones de seguimiento. Amistad es derivada, no hay solicitudes de amistad ni tabla separada.

### F25. Consultar biblioteca, reviews y likes personales

- **Biblioteca:** `app/perfil/biblioteca.tsx` cambia endpoint según pestaña: `GET /users/:id/library?collection=watched|watchlist|favorites&q=…`, `/lists?userId=…`, o `/users/:id/publications?collection=likes`.
- **Reviews:** `app/perfil/reviews.tsx` usa `/users/:id/publications?collection=reviews`.
- **Backend/base:** consultas de biblioteca/publicaciones calculadas usan `QuerySnapshot` de 20 minutos para páginas estables, con filtros normalizados. Las listas usan cursor por ID.
- **Vuelta:** `items,total,nextCursor`; se muestran tarjetas y cargar más. Quitar un anime usa F14/F15; no borra historial.

### F26. Crear, editar y consultar listas

- **Pantallas:** `app/perfil/listas/editar.tsx`, `[id].tsx`; también selector de listas desde ficha de anime.
- **Lectura:** `GET /lists` por autor/filtro/anime y `GET /lists/:id` para detalle. Al editar se precarga la lista y se buscan animes mediante F09.
- **Escritura:** `POST /lists` o `PATCH /lists/:id` con `{title,description,ordered,animeIds}`. Agregar/quitar un anime desde ficha reenvía la lista completa mediante `toggleAnime()`.
- **Backend/base:** valida entre uno y cien animes únicos, garantiza catálogo, controla autor en edición y reemplaza `ListItem` con posiciones en una transacción. POST guarda también `Operation`.
- **Vuelta:** `{list}` con autor, items ordenados, IDs, cantidad y likes; se ingiere y actualiza el detalle.
- **Like de lista:** `PUT /lists/:id/like` o `DELETE`; actualiza `ListLike` y devuelve estado/conteo. No comparte tabla con likes de publicaciones.

### F27. Aura, misiones y rangos

- **Pantallas:** tab Aura, `aura/misiones.tsx`, `aura/rangos.tsx` → `useMissions()` → `GET /me/aura`.
- **Backend/base:** `synchronizedProgress()` consulta biblioteca vista, géneros, reviews y recompensas; otorga `MissionClaim` faltantes y calcula puntos/rango.
- **Reglas:** etapas de 1/5/10/25/50/100 animes distintos, generales y por género; recompensas 10/25/50/125/250/500 puntos; rangos en 0/100/500/1500/5000.
- **Vuelta:** puntos, estadísticas, misiones, recompensas, rangos y progreso; se adaptan etiquetas para la UI.
- **Diferencia con documentos antiguos:** actualmente las recompensas se otorgan automáticamente al marcar visto, crear rating/review, consultar `/me/aura` o reconciliar en arranque. La UI no necesita un reclamo manual.
- **API adicional:** `/me/missions` y `PUT /me/missions/:id/claim` siguen disponibles; el frontend actual no los invoca. El reclamo único protege contra otorgar puntos dos veces.
- **Local:** títulos, sufijos e insignias del selector de estilo son ejemplos con `useState`; elegirlos no envía una petición ni guarda equipamiento.

### F28. Ranking de cuentas

- **Pantalla:** `app/aura/ranking.tsx` → `GET /ranking?scope=global|friends`.
- **Backend/base:** suma `MissionClaim.points`, cuenta vistos y usa `Follow` recíproco para amigos, incluyendo al usuario actual. Ordena por puntos y desempata por ID para paginar; iguales puntos comparten posición competitiva.
- **Vuelta:** cuentas, puntos, vistos, posición, rango y bloque `me`; UI adapta usuarios y muestra ranking paginado. Este endpoint no usa `QuerySnapshot`.

### F29. Tops de anime

- **Pantalla:** `app/explorar/tops.tsx`; precarga `/explore` para filtros y pide `GET /explore/tops?criterion=rating|views|trending&period=week|month|all&genre=…`.
- **Backend/base:** lee `RatingEntry` con anime, review opcional y referencia de voto vigente; agrupa métricas y crea `QuerySnapshot` con el orden completo.
- **Vuelta:** posición, anime y métricas por página; UI muestra cards y navegación a ficha.
- **Semántica:** `views` cuenta una contribución vigente por usuario/anime dentro del período; el promedio usa esos mismos votos. La opción `trending` de este módulo ordena por vistas y luego promedio; es diferente del score de Descubrir y de la tendencia de publicaciones. El historial no multiplica personas ni votos.

### F30. Mapa y detalle de país

- **Mapa:** `app/explorar/mapa/index.tsx` → `GET /explore/map?metric=reviews|views|popularity|anime`, con `animeId` obligatorio para métrica anime; también pide detalle del país seleccionado.
- **País:** `app/explorar/mapa/[pais].tsx` → `GET /explore/countries/:country` y `GET …/:country/reviews`, opcionalmente filtrados por anime. Se consulta `/anime/:id` si hace falta identificar el seleccionado.
- **Backend/base:** agrega solo `RatingEntry` vigentes, con `Anime` y `Publication`; devuelve contribuciones únicas, promedios, tops y comparaciones. Contribuciones sin país se informan aparte; no se asignan a un país ficticio ni heredan el de una entrada anterior.
- **Vuelta:** `WorldMap` usa geometría SVG local, pero valores, intensidad y nivel de color vienen de la respuesta. El detalle muestra estadísticas y reviews paginadas.
- **Semántica:** una contribución por usuario/anime, en el país del voto vigente. Si cambia de país al valorar, reemplaza su aporte previo; no cuenta en dos países para ese anime. Los períodos usan createdAt de la entrada vigente, incluso si volvió a ser vigente al editar estrellas. En agregados, reviews cuenta solo contribuciones vigentes vinculadas a review; las listas de publicaciones conservan todas las reviews históricas. Marcar visto sin rating no agrega una contribución geográfica.

## 7. API existente que no tiene una acción directa en la UI actual

Estos endpoints también forman parte del sistema, aunque su existencia no demuestra que haya una pantalla que los use:

| Método y ruta | Flujo del backend | Uso actual |
| --- | --- | --- |
| `GET /health` | Ejecuta `SELECT 1` y responde `{ok:true}` | Diagnóstico; público |
| `GET /anime?q=…&page=…` | Búsqueda directa del adaptador externo, sin el upsert de `/search` | La UI usa `/search?type=anime` |
| `GET /anime/statistics?ids=…` | Promedios y número de votos vigentes agrupados en SQLite | Llamada auxiliar automática del store |
| `PATCH /ratings/:id` | Edición de valoración sin review y autoría | Sin método dedicado del contexto actual |
| `GET /me/library` | Biblioteca propia con cursor por ID | UI usa `/users/:id/library` |
| `GET /me/favorites` | Favoritos ordenados de `LibraryEntry` | UI obtiene favoritos en el perfil |
| `GET /me/missions` | Progreso y recompensas sin sincronización automática de `/me/aura` | UI usa `/me/aura` |
| `PUT /me/missions/:id/claim` | Reclamo único validado en servidor | UI usa otorgamiento automático |
| `GET /feed?type=trending` | Ordena publicaciones por likes + comentarios, fecha e ID; guarda `QuerySnapshot` | Inicio solo ofrece Para ti, Siguiendo y Descubrir |

El backend también acepta `avatarUrl` HTTPS en la edición de perfil, pero la UI actual envía `avatarId`. No existe flujo implementado de subida binaria de imagen, recuperación de contraseña, eliminación de cuenta o edición/borrado de comentarios. Tampoco hay ruta de borrado de listas en los routers revisados.

## 8. Catálogo completo de rutas HTTP de negocio

Resumen por router, para contrastar con `ani-ren-backend/src/app.ts`. `PUT/DELETE` representa dos operaciones diferentes sobre la misma URL. Los filtros de cada flujo están descritos arriba.

| Módulo | Operaciones montadas bajo `/api` |
| --- | --- |
| Salud | `GET /health` |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` |
| Avatares | `GET /avatars` |
| Actividad | `POST /ratings`, `POST /reviews`, `PATCH /ratings/:id`, `PATCH /reviews/:id` |
| Lecturas | `GET /anime/statistics`, `GET /anime`, `GET /anime/:id`, `GET /publications`, `GET /publications/:id`, `GET /me/anime/:animeId/activity` |
| Posteos | `POST /posts`, `PATCH /posts/:id` |
| Social | `PATCH /me/profile`, `GET /users/:id`, `PUT/DELETE /me/following/:userId`, `GET /users/:id/followers`, `GET /users/:id/following`, `GET /users/:id/friends`, `PUT/DELETE /publications/:id/like`, `GET/POST /publications/:id/comments`, `DELETE /publications/:id` |
| Feeds | `GET /feed` distribuido entre routers según `type=for-you|trending|following` |
| Publicaciones por cuenta | `GET /users/:id/publications` |
| Biblioteca | `GET /me/library`, `PATCH /me/library/:animeId`, `GET /me/favorites`, `PUT /me/favorites`, `GET /users/:id/library` |
| Listas | `GET/POST /lists`, `GET/PATCH /lists/:id`, `PUT/DELETE /lists/:id/like` |
| Búsqueda | `GET /search` |
| Descubrimiento | `GET /discover` |
| Aura | `GET /me/aura`, `GET /me/missions`, `PUT /me/missions/:id/claim`, `GET /ranking` |
| Explorar | `GET /explore`, `GET /explore/tops`, `GET /explore/map`, `GET /explore/countries/:country`, `GET /explore/countries/:country/reviews` |
| Extras | `GET /anime/:id/extras` |
| Streaming | `GET /anime/:id/streaming` |

Además, `GET /media/avatars/...` sirve archivos estáticos fuera de `/api`. Registro, login, salud y archivos de avatar no pasan por la protección global de negocio; `/auth/me` y `/auth/logout` tienen su propia comprobación de sesión.

El orden de routers importa: descubrimiento captura `for-you`; consultas de publicaciones captura `trending`; social resuelve `following`. No son tres llamadas encadenadas para obtener un feed.

## 9. Flujos transversales que afectan el resultado

### Paginación

- Catálogo: `page` / `nextPage`. La consulta de personajes fue retirada; `/extras` conserva `page` por compatibilidad y siempre devuelve `nextPage: null`.
- Consultas ordinarias de publicaciones, comentarios, relaciones y listas: cursores por ID ligados al ámbito de consulta.
- Para ti y Descubrir: snapshots persistidos por cuenta durante 20 minutos.
- Biblioteca pública autenticada, publicaciones por cuenta, tendencia de publicaciones y tops: `QuerySnapshot` con resultado JSON completo y paginación por offset. Conserva como máximo una cantidad acotada de snapshots recientes por cuenta.
- Ranking: cursor por puntos e ID, sin congelar todo el ranking.
- `usePage.more()` concatena resultados. Si al continuar recibe 410, reinicia la consulta; no reutiliza una selección vencida.

### Errores: camino de regreso

```mermaid
flowchart LR
  F[Validación, permisos, DB o proveedor falla] --> B[errorHandler o fallback específico]
  B --> J[HTTP + JSON error o respuesta degradada]
  J --> C[ApiClient / Session]
  C --> Q[Hook: error y reintento]
  C --> A[Acción: error local o RemoteNotice]
  C --> S[401 protegido: limpiar sesión]
  Q --> UI[Pantalla]
  A --> UI
  S --> L[Login]
```

La forma de error habitual es `{error:{code,message,fields?}}`. Zod produce 400; conflictos únicos 409; ausencia de sesión 401; autoría 403; recurso inexistente 404; selección vencida 410; cuerpo excesivo 413; límites 429. Los proveedores pueden producir 502/503 o una respuesta degradada en servicios que la contemplan.

El cliente conserva código y mensaje, pero no expone `fields` de Zod en su clase `ApiError`. Diferencia `TIMEOUT`, `NETWORK_ERROR` y JSON inválido. Su timeout por petición es de 20 segundos; no limita necesariamente la duración total de una acción con varias peticiones o con geolocalización previa.

### Cachés distintas

| Caché/estado | Dónde | Duración o invalidación |
| --- | --- | --- |
| Token | SecureStore / sessionStorage | Hasta borrado local; servidor valida su vencimiento |
| Entidades y respuestas frontend | Memoria de RemoteStore | Sin TTL general; caché se limpia tras mutación y store se reemplaza por sesión |
| Catálogo externo | Memoria backend | 50 respuestas válidas, un minuto; comparte solicitudes iguales en curso |
| Metadatos Anime | SQLite | Ficha intenta refrescar después de 24 horas; `ensureAnime` reutiliza lo existente |
| AniList extras | Memoria backend | Una hora; hasta 50 respuestas |
| TMDB | Memoria backend | Seis horas; hasta 500 respuestas, con deduplicación de solicitudes en curso |
| Selecciones paginadas | SQLite | 20 minutos; no son la caché HTTP |

Express declara `Cache-Control: no-store`, lo que no desactiva estas cachés internas. No se encontró WebSocket, SSE ni sondeo periódico en el flujo actual: cambios de otras cuentas llegan al volver a consultar, refrescar o invalidar.

### Procesos fuera de una acción de pantalla

- El arranque del backend conecta Prisma y reconcilia misiones completadas de las cuentas existentes antes de escuchar HTTP. Arrancar puede escribir `MissionClaim`.
- Los scripts `seed:*`, descarga de avatares y migraciones alimentan catálogo/cuentas/actividad o cambian esquema fuera de una petición móvil. No son acciones disponibles al usuario desde una pantalla.
- Los archivos `mock.ts`, `usuarios-demo.json`, `feed.ts` y `missions.ts` conservan referencias históricas. Los flujos activos revisados usan `data.ts`, API y reglas del servidor; no debe deducirse su funcionamiento a partir de un TODO antiguo.

## 10. Hallazgos para revisar en la siguiente etapa

Estos puntos surgen del código; los riesgos descritos requieren reproducir el recorrido para medir su impacto. No se modificó la implementación como parte de este mapa.

| Punto | Evidencia | Consecuencia o verificación pendiente |
| --- | --- | --- |
| Consulta de personajes/voces retirada | Ficha y query de `anime-extras.ts` | Se eliminó el consumo de reparto solicitado por el usuario; se conservan identidad, enlaces, streaming y sinopsis. No se modificó SQLite |
| Documentación histórica consolidada | Limpieza documental del 4/11/2026 | Se eliminaron planes/resúmenes obsoletos y actualizaron README, API y pendientes; sesión web en sessionStorage y premios automáticos siguen implementados |
| Guardado separado de estadísticas: corregido | `remote.ts`: solo lecturas GET hidratan estadísticas | Una review confirmada se ingiere y resuelve sin depender de ese GET auxiliar; fallos posteriores pertenecen a la consulta de pantalla, que permite reintentar sin volver a publicar. Verificado con pruebas unitarias e integración HTTP/SQLite |
| Guardado de perfil y favoritos separado | `app/perfil/editar.tsx`, `ProfilesContext.tsx` | Puede haber éxito parcial; además el perfil se recarga antes de escribir favoritos, por lo que sus entidades pueden conservar el orden previo hasta otra consulta de perfil |
| Caché sin vencimiento general y sin sincronización en vivo | `RemoteStore.load()` y hooks | Volver a una pantalla puede reutilizar datos previos; comprobar refresco de cambios hechos por otra cuenta |
| Algunos helpers leen solo caché con query exacta | `AppState.getCollection()`, `SocialContext.ids()` | Consultas con filtros o límites usan otra clave; no confundir entidades cargadas o una página parcial con la colección completa |
| Datos parciales para reviews de amigos | Ficha filtra `reviews` locales y `friendIds` derivados de usuarios ya ingeridos | La sección puede depender de qué cuentas/publicaciones se cargaron antes; comprobar con amigos fuera de la primera página |
| Un GET puede escribir | `/search?type=anime`, `/anime/:id`, `/me/aura`, selecciones paginadas | Revisar efectos, costo y consistencia aunque se trate de una consulta desde UI |
| Duplicación en mapa/tops: corregida | `explore.service.ts` filtra por voto vigente antes de país/período | Una contribución por usuario/anime; se conserva historial. La ficha distingue cantidad histórica de valoraciones/reviews de cantidad de votantes. Queda pendiente porcentaje mundial del mapa |
| Geolocalización duplicada | Editor de review frente a `src/location/country.ts` | El editor no comparte el timeout explícito del helper de streaming; probar permisos, servicios apagados y espera prolongada |
| Metadatos visuales fijos | `app/explorar/anime/[id].tsx` | `TV` y `Finalizado` no necesariamente corresponden al anime seleccionado |
| DTOs muy permisivos en frontend | `Wire = Record<string, any>` en `remote.ts` | Los tipos no garantizan el contrato recibido; conviene revisar cada respuesta y sus valores nulos durante la auditoría |
| Colecciones completas en varias selecciones de servidor | Búsqueda local, Para ti, Descubrir, Aura, explorar y ranking | Correctitud y rendimiento deben medirse con volumen representativo; no asumir que paginar evita calcular todo el conjunto |
| Sesión web persistida por pestaña | `tokenStorage.web.ts` | El README actualizado documenta sessionStorage; revisar ese contrato en el análisis de sesión |

## 11. Cómo continuar el análisis de punta a punta

Orden sugerido para recorrer la app con este mapa como índice:

1. **Sesión (F01–F04):** entrada, token, restauración, errores, vencimiento y logout.
2. **Búsqueda y ficha (F09–F13):** consulta externa, persistencia de metadatos, estadísticas propias, datos faltantes y secciones independientes.
3. **Rating/review (F16–F18):** cuerpo exacto, transacción, voto vigente, país, idempotencia, refrescos y pantalla de destino.
4. **Biblioteca y favoritos (F14–F15, F25):** diferencias entre visto y valoración, orden, quitar elementos y páginas completas.
5. **Comunidad y contenido (F19–F24, F26):** permisos, likes, respuestas, borrado, perfiles, seguimiento y listas.
6. **Feeds, Aura y métricas (F05–F08, F27–F30):** criterios, exclusiones, otorgamiento, snapshots, expiración y etiquetas visibles.

Para cada recorrido registrar: acción exacta → archivo y función frontend → método/URL/headers/body → validación y función backend → consultas/escrituras Prisma y transacción → JSON de respuesta → adaptación/caché/invalidation → componente y resultado visible. Repetir con vacío, error, reintento, otra cuenta y recarga cuando corresponda.

La validación dinámica debe usar cuentas y bases aisladas. Hay pruebas HTTP/SQLite en `ani-ren-backend/tests` y pruebas frontend de API, sesión, estado remoto y helpers en `ani-ren-app/tests`. Los scripts `session.integration.cjs`, `remote.integration.cjs` y `browser.integration.cjs` no están incluidos en el glob de `npm test` del frontend; deben revisarse y ejecutarse explícitamente si se quiere acreditar esos recorridos. No se reportan como ejecutados en esta revisión.
