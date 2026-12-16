# Plan de Refactorización: ani-ren-app

> **Objetivo:** Optimizar el código existente sin agregar funcionalidades nuevas. Eliminar código muerto del prototipo inicial, simplificar el árbol de componentes/providers, mejorar la legibilidad y evitar peticiones en cascada innecesarias al backend.

---

## Índice de Refactorizaciones

1. [Eliminación de archivos muertos heredados del prototipo mock](#1-eliminación-de-archivos-muertos-heredados-del-prototipo-mock)
2. [Aplanar la pirámide de Providers fantasma en `app/_layout.tsx`](#2-aplanar-la-pirámide-de-providers-fantasma-en-app_layouttsx)
3. [Optimizar la invalidación de caché en `src/api/remote.ts`](#3-optimizar-la-invalidación-de-caché-en-srcapiremotets)
4. [Depurar importaciones y referencias huérfanas en `src/data.ts`](#4-depurar-importaciones-y-referencias-huérfanas-en-srcdatats)
5. [Limpieza y modularización de `src/components.tsx`](#5-limpieza-y-modularización-de-srccomponentstsx)

---

## 1. Eliminación de archivos muertos heredados del prototipo mock

### Archivos afectados (a eliminar físicamente):
* `src/mock.ts` (~15.0 KB)
* `src/feed.ts` (~2.4 KB)
* `src/missions.ts` (~2.0 KB)
* `src/login.ts` (~0.6 KB)
* `src/usuarios-demo.json` (~0.2 KB)

### Motivo:
Antes de conectar el backend Express real, la app usaba un almacén estático en memoria simulando animes, usuarios ficticios y misiones hardcodeadas. Ninguna pantalla (`app/**`) ni ningún test activo (`tests/**`) importa estos archivos. Suman más de 20 KB de ruido visual que confunde a quien lee el proyecto.

### Cómo implementarlo:
1. Eliminar los archivos con Git o PowerShell:
   ```powershell
   Remove-Item "src/mock.ts", "src/feed.ts", "src/missions.ts", "src/login.ts", "src/usuarios-demo.json"
   ```
2. Ejecutar chequeo de tipos para garantizar cero roturas:
   ```powershell
   npm run typecheck
   ```

---

## 2. Aplanar la pirámide de Providers fantasma en `app/_layout.tsx`

### Archivo: `app/_layout.tsx`
* **Líneas a modificar:** 10 a 16 (imports) y 23 a 37 (árbol de providers).

### Problema actual:
En `_layout.tsx` existe un anidamiento excesivo de 7 niveles de proveedores:
```tsx
<SafeAreaProvider>
  <SessionProvider>
    <RemoteProvider>
      <ProfilesProvider>        {/* ❌ Retorna solo <Fragment>{children}</Fragment> */}
        <SocialProvider>        {/* ❌ Retorna solo <Fragment>{children}</Fragment> */}
          <PublicationsProvider>{/* ❌ Retorna solo <Fragment>{children}</Fragment> */}
            <ListsProvider>     {/* ❌ Retorna solo <Fragment>{children}</Fragment> */}
              <AppStateProvider>{/* ❌ Retorna solo <Fragment>{children}</Fragment> */}
                <SessionNavigation />
              </AppStateProvider>
            </ListsProvider>
          </PublicationsProvider>
        </SocialProvider>
      </ProfilesProvider>
    </RemoteProvider>
  </SessionProvider>
</SafeAreaProvider>
```
Al inspeccionar `ProfilesContext.tsx`, `SocialContext.tsx`, `PublicationsContext.tsx`, `ListsContext.tsx` y `AppState.tsx`, sus componentes `*Provider` **no tienen estado ni contexto propio**: son simples cascarones vacíos que devuelven `<Fragment>{children}</Fragment>` porque la lógica real fue migrada a `RemoteContext`.

### Implementación sugerida:

#### En `app/_layout.tsx` (Líneas 20-40):
```tsx
// ANTES (Líneas 21-39):
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <RemoteProvider>
          <ProfilesProvider>
            <SocialProvider>
              <PublicationsProvider>
                <ListsProvider>
                  <AppStateProvider>
                    <SessionNavigation />
                  </AppStateProvider>
                </ListsProvider>
              </PublicationsProvider>
            </SocialProvider>
          </ProfilesProvider>
        </RemoteProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

// DESPUÉS (Limpio, legible y directo):
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <RemoteProvider>
          <SessionNavigation />
        </RemoteProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
```

*Nota:* Los hooks `usePublications()`, `useSocial()`, `useLists()`, `useProfiles()` y `useAppState()` siguen funcionando exactamente igual en las pantallas porque internamente consumen `useRemote()` directamente.

---

## 3. Optimizar la invalidación de caché en `src/api/remote.ts`

### Estado: coherencia corregida; optimización granular pendiente

**Archivo:** `src/api/remote.ts`, función `mutate`, inmediatamente antes de incrementar `revision`.

La invalidación por coincidencias de ruta se retiró porque conservaba respuestas obsoletas:

- Biblioteca/favoritos afectan actividad del anime, perfiles, Aura y recomendaciones.
- Listas afectan también los `listIds` de la actividad del anime.
- Seguir/dejar de seguir afecta feed, descubrimiento y rankings sociales.
- Los likes actualizan la entidad, pero las respuestas de consultas cacheadas también contienen contadores y `likedByMe`.

### Implementación actual

Después de procesar la respuesta confirmada y actualizar las entidades:

```typescript
cache.clear();
revision++;
if (!likeOnly) feedRevision++;
emit();
```

Se invalida la caché de consultas, no el almacén de entidades. Los likes mantienen la revisión del feed para conservar sus páginas montadas; las cargas posteriores obtienen respuestas actuales. Las escrituras fallidas no invalidan consultas. Las revisiones impiden que lecturas iniciadas antes de una escritura vuelvan a llenar la caché con respuestas antiguas.

**Límite conocido:** esta corrección prioriza coherencia y conserva la recarga global anterior. No implementa una mejora de rendimiento. La invalidación granular necesita dependencias explícitas entre mutaciones y consultas, revisiones acordes y pruebas con caché precargada. No basta con buscar fragmentos de URL. No se ha demostrado aquí que la recarga global cause bloqueos de SQLite.

### Verificación

- `tests/remote.test.cjs`: consultas precargadas de biblioteca, favoritos, listas y seguimiento; likes sin reiniciar la paginación; escrituras fallidas y respuestas tardías.
- `tests/remote.integration.cjs`: contratos reales contra backend con base de datos temporal, incluyendo actividad, favoritos, totales del perfil y cambios del feed al seguir usuarios.

```powershell
npm run typecheck
npm test
node tests/remote.integration.cjs
npm run lint
```

---

## 4. Depurar importaciones y referencias huérfanas en `src/data.ts`

### Archivo: `src/data.ts`
* **Líneas a modificar:** 70 a 108.

### Problema actual:
`src/data.ts` exporta arrays mutables globales (`anime`, `users`, `lists`, `reviews`, `genres`, `seasons`, `countries`) y funciones como `getRankProgress` que ya no calculan nada real (tienen comentarios como `// Compatibility presentation only; rank selection comes from the server`).

```typescript
// Líneas 100-105:
export const getRankProgress = (_value: number) => ({
  rank: 'Novato',
  nextRank: undefined as string | undefined,
  total: 0,
});
```

### Implementación sugerida:
1. Eliminar funciones mock huérfanas como `getRankProgress` que ya no se usan en pantallas (ahora se usa `useMissions().rankProgress`).
2. Mantener únicamente los tipos TypeScript canónicos (`Anime`, `User`, `AnimeList`, `Country`) y las utilidades puras de métricas del mapa (`mapMetrics`, `getMapMetric`).

---

## 5. Limpieza y modularización de `src/components.tsx`

### Archivo: `src/components.tsx`
* **Tamaño actual:** ~34.4 KB (más de 800 líneas en un solo archivo).

### Problema actual:
`components.tsx` agrupa más de 12 componentes totalmente dispares:
* Componentes de interfaz genéricos: `Action`, `Dialog`, `Screen`, `SearchBar`, `EmptyState`.
* Componentes sociales de dominio: `PublicationCard`, `CommentItem`, `FollowButton`.
* Componentes de anime: `AnimeCard`, `StarRating`, `RankInsignia`.

Al estar todo en un único archivo gigante, cualquier cambio menor en el estilo de un botón obliga a recompilar y revisar cientos de líneas no relacionadas.

### Implementación sugerida:
Organizar dentro de una subcarpeta `src/components/`:
* `src/components/ui/`: `Button.tsx`, `Dialog.tsx`, `Screen.tsx`, `SearchBar.tsx`.
* `src/components/social/`: `PublicationCard.tsx`, `FollowButton.tsx`, `Avatar.tsx`.
* `src/components/anime/`: `AnimeCard.tsx`, `StarRating.tsx`.
* Mantener `src/components.tsx` como un archivo barril (`index.ts`) que re-exporta todo, garantizando que ninguna pantalla de `app/` tenga que cambiar sus imports.

---

## Verificación del Refactor
Luego de aplicar cada paso:
```powershell
npm run typecheck
npm test
npm run lint
```
