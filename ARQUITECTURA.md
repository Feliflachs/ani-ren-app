# Ani-Ren: arquitectura

Cómo está armada la app y por qué. El detalle de cada ruta está en [API.md](../ani-ren-backend/API.md) y las fórmulas de los feeds en [REGLAS_SOCIALES.md](../ani-ren-backend/docs/REGLAS_SOCIALES.md).

## Las tres partes

```mermaid
flowchart LR
    App[App Expo / React Native] -->|HTTP + token| API[API Express + TypeScript]
    API -->|Prisma| DB[(SQLite)]
    API --> Ext[Jikan · AniList · TMDB]
```

- **Frontend (`ani-ren-app`)**: pantallas, navegación y estado de la sesión. No accede a la base ni a proveedores externos.
- **Backend (`ani-ren-backend`)**: autenticación, validación, reglas de negocio y acceso a datos. Es el único que conoce las claves de TMDB.
- **Base (SQLite + Prisma)**: usuarios, actividad, publicaciones y relaciones.

Todas las reglas (puntos de Aura, feeds, rankings, mapa) viven en el servidor: el cliente nunca manda puntos ni decide qué se recomienda.

## Frontend

```text
app/                      Rutas de Expo Router (cada archivo es una pantalla)
  _layout.tsx             Providers y rutas protegidas según haya sesión
  (tabs)/                 Inicio, Explorar, Crear, Aura y Perfil
  login/ crear/ explorar/ inicio/ perfil/ aura/
src/
  api/client.ts           fetch con token, timeout y errores tipados; sin reintentos automáticos
  api/session.ts          restaurar, iniciar y cerrar sesión; un 401 cierra la sesión
  api/tokenStorage*.ts    SecureStore en el celu, sessionStorage en web
  api/remote.ts           caché de lecturas, adaptación de respuestas y escrituras
  context/RemoteContext   useQuery / usePage sobre ese store
  context/*Context, AppState   hooks por tema: publicaciones, social, listas, perfiles, actividad
  components.tsx          componentes compartidos (tarjetas, botones, estrellas…)
  data.ts                 entidades recibidas de la API, compartidas en memoria
```

**Flujo de una lectura:** la pantalla llama a `useQuery`/`usePage` → `remote.ts` busca en caché o pide a la API → `ingest()` normaliza animes, usuarios, publicaciones y listas en `data.ts` → los suscriptores se re-renderizan.

**Flujo de una escritura:** la pantalla llama a un hook (`usePublications().saveReview`, `useSocial().toggleFollowing`…) → `store.mutate()` envía el pedido (los POST con `Idempotency-Key`) → al confirmar, limpia la caché y sube `revision`, y las consultas montadas se vuelven a pedir. `store.action()` además ignora un segundo toque mientras el primero está en curso.

Los stores de sesión y remoto viven fuera de React y se conectan con `useSyncExternalStore`. Al cambiar de cuenta sube `generation` y se remonta todo el árbol, así no quedan datos de otra cuenta.

## Backend

```text
src/
  index.ts                conecta Prisma, otorga misiones pendientes y abre el servidor
  app.ts                  createApp(): CORS, JSON, sesión, rate limit y routers
  config/config.ts        variables de entorno validadas con zod
  modules/
    auth/                 registro, login, sesión (scrypt + token con hash SHA-256)
    activity/             estrellas y reviews; lecturas de anime y publicaciones
    community/            posteos, perfiles, seguir, likes, comentarios
    discovery/            Para ti y Descubrir con sus fórmulas
    library/ lists/ search/ explore/ aura/ streaming/ catalog/
  shared/                 validación, errores, serializadores, paginación,
                          idempotencia (operations.ts) y selecciones (selection.ts)
prisma/schema.prisma      modelo de datos
tests/                    pruebas HTTP sobre SQLite aislado
```

## Decisiones y por qué

| Decisión | Por qué |
| --- | --- |
| `createApp()` recibe base, catálogo y proveedores por parámetro | Los tests inyectan proveedores falsos y una base aislada; se puede cambiar de proveedor sin tocar rutas |
| La base guarda el hash del token, no el token | Si se filtra `dev.db` no salen sesiones usables |
| `Idempotency-Key` en los POST (`Operation`) | Si se pierde la respuesta, reintentar devuelve el mismo resultado y no duplica la review o el comentario |
| Estrellas (`RatingEntry`) separadas del texto (`Publication`) | Se puede votar sin escribir, editar sin perder historial y borrar una review sin borrar el voto |
| `LibraryEntry.currentRatingId` = voto vigente | El mapa, los tops y los promedios cuentan un voto por persona y anime |
| Selecciones congeladas 20 minutos (`FeedSnapshot`, `QuerySnapshot`…) | Las páginas siguientes no se mezclan aunque entren likes o publicaciones nuevas; si vence, la API responde 410 y el front recarga |
| Aura se otorga en la misma transacción que la actividad | No hay puntos sin actividad ni actividad sin puntos |
| Catálogo con cola (1 pedido cada 1,1 s), caché y deduplicación | Respetar el límite de Jikan; los animes usados se copian a la tabla `Anime` |
| El país se guarda en la valoración, no en el perfil | El mapa refleja dónde se vio cada anime; nunca se mandan coordenadas |

## Dónde tocar

| Para cambiar | Mirar |
| --- | --- |
| Aspecto de tarjetas, botones o estrellas | `src/components.tsx`, `src/theme.ts` |
| Una pantalla | su archivo en `app/` |
| Acceso a pantallas según la sesión | `app/_layout.tsx` |
| Dirección del backend | `.env.local` (`EXPO_PUBLIC_API_URL`) |
| Caché o refrescos | `src/api/remote.ts`, `src/context/RemoteContext.tsx` |
| Reglas de reviews | backend `modules/activity/activity.ts`, `shared/validation.ts` |
| Recomendaciones | backend `modules/discovery/` |
| Mapa y tops | backend `modules/explore/` |
| Forma de las respuestas | backend `shared/serializers.ts` |
| Tablas o columnas | backend `prisma/schema.prisma` + una migración |
