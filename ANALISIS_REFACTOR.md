# Análisis de refactor

Diagnóstico de los dos repos (rama `correcciones-final`, 16/12/2026). **Acá no se cambió nada**: cada punto dice qué hay, dónde está, por qué conviene cambiarlo y cómo, para hacerlo después sin adivinar.

## Herramientas y resultado general

| Herramienta | Qué busca | Resultado |
| --- | --- | --- |
| `jscpd` | Código copiado y pegado (5+ líneas iguales) | 17 bloques repetidos, **1,1 % del código**: muy bajo |
| `knip` | Archivos, exports y dependencias sin uso | Back: 4 hallazgos. Front: 8 hallazgos, varios falsos positivos (abajo) |
| `tsc --noUnusedLocals --noUnusedParameters` | Variables y parámetros sin uso | Back: 1 (`tmdb.ts`). Front: 0 |
| Revisión manual | Repeticiones de lógica que las herramientas no ven porque el texto no es idéntico | Ver puntos B1 y B2 |

Ninguna herramienta encontró errores: todo esto es orden y mantenimiento, no bugs.

### Falsos positivos (no tocar)

- `src/api/tokenStorage.web.ts`: knip dice que no se usa, pero Expo lo elige solo cuando corre en web en lugar de `tokenStorage.ts`.
- `tests/*.integration.cjs`: no entran en `npm test` pero se corren a mano (ver README).
- `@playwright/test`: lo usa `tests/browser.integration.cjs`.
- `expo-updates` / `expo-system-ui`: knip los infiere de la configuración de Expo; no están en `app.json` ni se usan. Ignorar.

## Prioridad

Cada punto lleva una prioridad:

- **Alta**: conviene hacerlo, y varios se tocan igual durante las correcciones.
- **Media**: mejora real, sin apuro.
- **Baja**: prolijidad.

---

## Backend (`ani-ren-backend`)

### B1. El cursor de paginación se arma y se lee en 6 lugares distintos · Hecho (`encodeCursor`/`decodeCursor` en `src/shared/pagination.ts`)

**Dónde:** cada archivo decodifica (`Buffer.from(cursor, 'base64url')` + `JSON.parse` + validación zod) y codifica a mano:

| Archivo | Lee | Arma |
| --- | --- | --- |
| `src/shared/pagination.ts` | 16 | 32 |
| `src/shared/selection.ts` | 19 | 45 |
| `src/modules/discovery/discovery.ts` | 73 | 95 |
| `src/modules/discovery/anime-discovery.ts` | 21 | 95 |
| `src/modules/search/search.ts` | 56 | 74 (más su propio `selectPage`, línea 44) |
| `src/modules/aura/aura.ts` | 61 | 85 |

**Por qué:** es la misma idea seis veces: el mismo chequeo de formato, la misma decodificación y el mismo error, cambiando solo los campos del cursor y el mensaje. Si mañana hay que cambiar el formato del cursor o arreglar un caso borde, hay que acordarse de los seis. jscpd no lo detecta porque cada copia tiene campos distintos.

**Cómo:** dos funciones en `src/shared/pagination.ts`: `encodeCursor(objeto)` y `decodeCursor(texto, esquemaZod)`, que tiren siempre el mismo `ApiError(400, 'INVALID_CURSOR')`. Cada módulo pasa su esquema. El `selectPage` de `search.ts` probablemente pueda usar `readPage`/`pageResult` directamente.

### B2. Tres clientes externos repiten la misma caché y cola · Media

**Dónde:**
- `src/modules/catalog/catalog.ts:58-114` (`JikanCatalog.request`): caché de 50, pedidos en vuelo compartidos, cola de 1 cada 1,1 s, bloqueo por 429.
- `src/modules/catalog/anime-extras.ts:66-116` (`AniListExtras.get`): lo mismo con 1 cada 2,1 s.
- `src/modules/streaming/tmdb.ts:10-35`: caché de 500 y pedidos en vuelo compartidos.

**Por qué:** es el mismo mecanismo ("no pedir dos veces lo mismo, respetar el límite del proveedor") escrito tres veces. Un arreglo en uno no llega a los otros. Separarlo deja cada clase con una sola responsabilidad (hablar con su proveedor): es el ejemplo más claro de la **S** de SOLID que se puede mostrar en el back.

**Cómo:** una clase `RateLimitedCache` en `src/shared/` con opciones (`maxEntries`, `ttlMs`, `minIntervalMs`) y un método `run(clave, tarea)`. Las tres clases la usan. Los tests de `catalog`, `anime-extras` y `streaming` ya cubren el comportamiento, así que avisan si algo se rompe.

### B3. Crear una valoración y crear una review repiten el mismo bloque · Hecho (`recordRating` en `activity.ts`)

**Dónde:** `src/modules/activity/activity.ts`, rutas `POST /ratings` (16-34) y `POST /reviews` (36-64). Lo repetido:
- comprobar reintento (`replay`) y `ensureAnime`: 22-25 y 45-48;
- marcar visto con el voto vigente (`libraryEntry.upsert`): 27-31 y 56-60;
- otorgar Aura.

**Por qué:** las dos rutas registran "vi este anime con estas estrellas"; la review agrega el texto. Si cambia la regla de qué pasa al votar (por ejemplo, el país), hoy hay que cambiarla en los dos lugares.

**Cómo:** una función `recordRating(tx, userId, data)` que crea el `RatingEntry`, actualiza la biblioteca y otorga Aura. `/reviews` la llama y después crea la `Publication`.

### B4. `social.ts` hace seis cosas distintas · Descartado (no vale sumar archivos)

**Dónde:** `src/modules/community/social.ts` (203 líneas):

| Líneas | Responsabilidad |
| --- | --- |
| 32 | editar perfil |
| 54 | ver perfil |
| 78 | seguir / dejar de seguir |
| 99 | seguidores, seguidos y amigos |
| 128 | likes |
| 145-175 | comentarios |
| 176 | borrar publicación |
| 190 | feed Siguiendo |

**Por qué:** responsabilidad única (**S** de SOLID). Para cambiar los comentarios hay que abrir un archivo que también maneja perfiles y seguidores. Ya existe `community/posts.ts`, así que la separación tiene precedente.

**Cómo:** partirlo en `community/profiles.ts` (perfil y conexiones), `community/follows.ts` y `community/interactions.ts` (likes, comentarios, borrado). El feed Siguiendo puede ir a `discovery/`, junto a Para ti. Sin cambiar ninguna ruta.

### B5. El patrón PUT/DELETE para alternar está tres veces · Baja

**Dónde:**
- `social.ts:78`: seguir.
- `social.ts:128`: like de publicación.
- `src/modules/lists/lists.ts:87`: like de lista.

**Por qué:** las tres hacen lo mismo: validar el cuerpo vacío, `upsert` si es PUT o `deleteMany` si es DELETE, y devolver el estado y el contador. Va de la mano con la corrección 3: las tres son acciones que van a pasar a ser optimistas.

**Cómo:** evaluarlo después de las correcciones. Si las tres quedan iguales, se pueden unificar en un helper `toggleRoute(...)`. Si no, dejarlas.

### B6. `res.locals.identity as Identity` se repite 39 veces · Baja

**Dónde:** 14 archivos de `src/modules/`; más que nada `social.ts` (8), `lists.ts` (5) y `activity.ts`, `aura.ts` y `library.ts` (4 cada uno).

**Por qué:** un cast escrito a mano 39 veces. Si cambia la forma de la sesión, se rompen 39 lugares, y el cast esconde errores de tipos.

**Cómo:** una función `currentUser(res)` en `modules/auth/auth.ts` que devuelva el `userId`.

### B7. Exports y parámetros sin uso · Baja

| Dónde | Qué |
| --- | --- |
| `src/modules/aura/aura.rules.ts:14` | `ranks` no se usa en ningún lado: se puede borrar |
| `src/shared/validation.ts` | `handleSchema`, `passwordSchema`, `scoreSchema`, `dateSchema` solo se usan dentro del archivo: sacarles el `export` |
| `src/modules/explore/explore.service.ts:5` | El tipo `Period` solo se usa adentro: sacarle el `export` |
| `src/modules/streaming/tmdb.ts:37` | `get(id, …)` no usa `id`. La interfaz `RegionalProvider` (`streaming.ts:9`) lo exige; quitarlo de la interfaz o dejarlo como `_id` |

**Por qué:** cada `export` dice "esto lo usa alguien más", y no es cierto. Al limpiarlo, quien lee sabe qué es interno.

### B8. Ya anotados en `PLAN_FINAL.md`

- `GET /users/:id`: transacción para lecturas (`social.ts:57`).
- `busy_timeout` de SQLite (`config/config.ts`).

---

## Frontend (`ani-ren-app`)

### F1. Los campos de contraseña están copiados tres veces · Alta (va con la corrección 2)

**Dónde:**
- `app/login/index.tsx:84-95`
- `app/login/crear-cuenta.tsx:87-100` (contraseña) y `104-115` (confirmación)

jscpd también marca como repetidos los bloques `crear-cuenta.tsx:153-178` y `login/index.tsx:138-162`.

**Por qué:** la corrección 2 pide el botón de ver contraseña. Si se agrega en cada copia, el ojito queda escrito tres veces y puede quedar distinto en cada pantalla, contra el criterio visual.

**Cómo:** un componente `PasswordField` en `src/components.tsx` (etiqueta, `TextInput` y botón de ojo). Las dos pantallas lo usan. **Hacerlo como parte de la corrección 2.**

### F2. `useQuery` y `usePage` repiten su arranque · Alta (va con la corrección 3)

**Dónde:** `src/context/RemoteContext.tsx`: `useQuery` (41-75) y `usePage` (76-169) arman la misma clave, el mismo `useMemo` de argumentos, el mismo `retry` y casi el mismo `useEffect` (jscpd: 44-50 contra 84-92).

**Por qué:** la corrección 3 cambia cómo se refrescan los datos después de escribir. Con la lógica duplicada, hay que cambiarla dos veces y mantener las dos iguales.

**Cómo:** un hook interno `useRemoteKey(route, query, revision)` que devuelva `key`, `args` y `reload`; los dos hooks lo usan. Hacerlo al empezar la corrección 3.

### F3. La fila de anime (portada + título + datos) está dibujada en 6 lugares · Alta (criterio visual)

**Dónde, y cómo cambia en cada uno:**

| Archivo | Muestra |
| --- | --- |
| `app/(tabs)/crear.tsx:60-71` | año · 2 géneros |
| `app/crear/review/escribir.tsx:158-166` | año · episodios, todos los géneros, ★ con "—" si no hay |
| `app/perfil/listas/[id].tsx:107-115` | año · episodios, todos los géneros, ★ sin "—" |
| `app/perfil/listas/editar.tsx:224` | año · ★ sin redondear |
| `app/inicio/review/[id].tsx:238-245` (`animeLink`) | año · 2 géneros, con fondo |
| `src/components.tsx:795` | año · ★ con "—" |

**Por qué:** es justo lo que pediste evitar: el mismo elemento se ve distinto según la pantalla (unas redondean las estrellas y otras no; unas muestran "—" y otras no). Un único componente garantiza la misma estética en toda la app y un solo lugar para animarlo.

**Cómo:** un componente `AnimeRow` con variantes acotadas (por ejemplo, con géneros o con episodios) en `src/components.tsx`, y reemplazar las seis copias.

### F4. Colores escritos a mano fuera del tema · Media (criterio visual)

**Dónde:**

| Archivo | Colores |
| --- | --- |
| `src/components.tsx:32-36` | colores de cada rango (`#6EE7B7`, `#60A5FA`, `#FBBF24`, `#C084FC`) |
| `src/components.tsx:861` | `#292F35` |
| `src/components.tsx:1018`, `app/inicio/review/[id].tsx:449`, `app/(tabs)/explorar.tsx:189` y `:223` | 4 oscurecidos de fondo distintos: `rgba(0,0,0,0.75)`, `rgba(0,0,0,0.55)`, `rgba(13,13,18,0.65)`, `rgba(13,13,18,0.5)` |
| `src/WorldMap.tsx:94`, `:138`, `:145` | violetas del mapa |

**Por qué:** si el color no sale de `src/theme.ts`, cada pantalla termina con su propio tono. Hoy hay cuatro oscuros de fondo distintos para lo mismo.

**Cómo:** agregar a `theme.ts` `overlay` (uno o dos niveles), `rankColors` y los tonos del mapa, y usarlos desde ahí.

### F5. `components.tsx` tiene 1.109 líneas · Descartado (no vale sumar archivos)

**Dónde:** el archivo ya está dividido con comentarios por sección:

| Línea | Sección |
| --- | --- |
| 39 | Aura |
| 55 | estrellas |
| 95 | elementos repetidos |
| 131 | estructura |
| 204 | controles |
| 529 | progreso |
| 560 | listas |
| 605 | acciones sociales |
| 640 | publicaciones |

**Por qué:** encontrar algo en un archivo así cuesta, y cada cambio chico muestra un diff enorme.

**Cómo:** una carpeta `src/components/` con un archivo por sección y un `index.ts` que reexporte. Así las pantallas siguen importando igual.

### F6. Las filas del top por país se adaptan igual en dos pantallas · Baja

**Dónde:** `app/explorar/mapa/index.tsx:68-77` y `app/explorar/mapa/[pais].tsx:78-87`. Las dos hacen `adaptAnime({...row.anime, views, averageRating, popularity})` + `reviewCount`.

**Por qué:** si cambia lo que devuelve el back, hay que acordarse de las dos.

**Cómo:** una función `adaptTopRow(row)` en `src/api/country-top.ts`, que ya agrupa la lógica del top.

### F7. La conversión de fechas se escribe a mano tres veces · Hecho (`toDisplayDate`/`toApiDate` en `src/api/remote.ts`)

**Dónde:**
- `src/api/remote.ts:117` y `src/context/AppState.tsx:75`: `split('-').reverse().join('/')`.
- `src/context/PublicationsContext.tsx:16`: la inversa.

**Por qué:** la fecha de la API (año-mes-día) y la de pantalla (día/mes/año) se convierten a mano; un error en una copia muestra fechas distintas.

**Cómo:** `toDisplayDate()` y `toApiDate()` en un solo archivo.

### F8. El like de listas y el de publicaciones se actualizan distinto · Baja (va con la corrección 3)

**Dónde:**
- Publicaciones: `src/api/remote.ts:309-313` (`mutate` actualiza el contador).
- Listas: `src/context/ListsContext.tsx:37-48` (el hook lo hace a mano después).

**Por qué:** la misma acción resuelta de dos maneras. Con optimistic updates conviene un único camino.

**Cómo:** resolverlo dentro del diseño de la corrección 3.

### F9. Cosas sin uso · Hecho

| Dónde | Qué |
| --- | --- |
| `package.json` | `@react-native-async-storage/async-storage` no se importa en ningún lado (la sesión usa SecureStore y sessionStorage). Quitarla aliviana la instalación y el build |
| `src/data.ts:79` | `findUser` nadie lo usa; las pantallas usan el de `src/useDirectory.ts:6` |
| `src/data.ts:76` | `countries` nunca se llena; el mapa arma su propia lista (`WorldMap.tsx:26`). Solo aparece en `resetEntities` |
| `src/api/remote.ts:28`, `src/components.tsx:641` | `seasonLabel` y `SpoilerCover` solo se usan dentro de su archivo: sacarles el `export` |
| `src/api/auth.ts`, `src/api/session.ts`, `src/context/AppState.tsx`, `src/context/PublicationsContext.tsx`, `src/location/country.ts` | Tipos exportados que solo se usan adentro: `LoginResponse`, `Profile`, `AnimeActivity`, `PostDraft`, `ReviewDraft`, `CountryResult` |

### F10. Estructura de la barra de pestañas · Baja

**Dónde:** `app/(tabs)/_layout.tsx:34-90`: cinco `Tabs.Screen` copiados, cambiando solo el nombre, el título y el ícono (jscpd: 34 líneas repetidas).

**Por qué:** agregar o reordenar una pestaña obliga a copiar otro bloque entero.

**Cómo:** una lista `[{ name, title, icon }]` y un `map`. La pestaña Perfil (avatar en vez de ícono) queda aparte.

### F11. Para el oral, no para ya: cómo `remote.ts` reconoce lo que recibe

**Dónde:** `src/api/remote.ts:142-170` (`ingest`) adivina qué es cada objeto por sus campos: si tiene `externalId` y `title` es un anime, si tiene `handle` es un usuario, etc. Además, `Wire = Record<string, any>` deja los datos de la API sin tipar.

**Por qué:** cada tipo nuevo obliga a agregar otro `if` ahí: rompe la **O** de SOLID (abierto/cerrado). Funciona y está probado, así que **no conviene tocarlo antes del final**, pero es una buena respuesta si preguntan "¿qué mejorarían?".

---

## Orden sugerido

1. **Junto con las correcciones:**
   - F1 (contraseña) con la corrección 2.
   - F2 y F8 con la corrección 3.
   - F3 y F4 con las animaciones, para que el movimiento quede igual en todos lados.
2. **Después, sin apuro:** B1, B3 y B2, en ese orden (todos con tests que los cubren).
3. **Prolijidad:** B4–B7, F5–F7, F9 y F10.
4. **Solo para defender en el oral:** F11.
