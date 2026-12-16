# Plan para el final

Se trabaja en la rama `correcciones-final` de los dos repos. `main` queda igual a lo entregado.

## Correcciones pedidas

1. **Login automático después de registrarse.** Hoy `app/login/crear-cuenta.tsx` muestra "cuenta creada" y vuelve a `/login` a los 3 segundos.
2. **Botón para ver la contraseña** en login y registro.
   - Antes: crear un componente `PasswordField` (etiqueta, campo y ojito) y usarlo en `app/login/index.tsx` y en los dos campos de `app/login/crear-cuenta.tsx`. Hoy el campo está copiado tres veces; así el ojito se escribe una sola vez (ver F1 en `ANALISIS_REFACTOR.md`).
3. **Feedback inmediato (optimistic updates) en toda acción asincrónica.** Like, visto, watchlist, favorito, seguir, like de listas, comentar, etc. La UI cambia al instante y bloquea el doble toque; si el backend falla, se revierte y se avisa. Hoy `store.mutate()` espera la respuesta y después recarga todas las consultas.
   - Antes: en `src/context/RemoteContext.tsx`, sacar a un hook interno lo que `useQuery` y `usePage` repiten (clave, argumentos, reintento), para cambiar el refresco una sola vez (F2).
   - De paso: el like de listas (`ListsContext.tsx`) y el de publicaciones (`remote.ts`) se actualizan por caminos distintos; que queden con uno solo (F8).

## Movimiento en la interfaz

Hoy la app no tiene ninguna animación y se siente quieta. Se agrega movimiento de a poco, con `react-native-reanimated` (ya instalado, sin uso). Sin expandir tarjetas ni efectos por todos lados: primero estos, después se evalúa.

Antes de animar:
- Un solo componente `AnimeRow` para la fila portada + título + datos, que hoy está dibujada en 6 pantallas con diferencias (F3). Si no, cada copia se anima distinta.
- Pasar a `src/theme.ts` los colores escritos a mano: oscurecidos de fondo, colores de rangos y del mapa (F4).

1. **Botones que responden al toque.** Like, visto, favorito, watchlist y seguir: un "latido" corto y el ícono pasa de vacío a lleno con un fundido. Es el feedback inmediato de la corrección 3, así que se hacen juntas.
2. **Cargas con tarjetas fantasma.** Reemplazar el "Cargando…" con spinner (`src/remote-ui.tsx`) por siluetas grises de las tarjetas que después se llenan con el contenido.
3. **Pestañas con indicador que se desliza.** En Para ti / Siguiendo / Descubrir (y en las demás pestañas de la app), la marca de la activa se desliza hasta la nueva en vez de saltar, como en Instagram.
4. **Comentarios.** La estructura está bien (hilos, respuestas, avatar). Mirarlos en la app y pulir solo lo visual (separación, jerarquía, dónde va la caja de escribir) respetando el criterio de abajo; después, que los comentarios nuevos y las respuestas aparezcan con un fundido corto.

### Criterio visual

- Una sola estética en toda la app: lo nuevo usa los mismos colores, tamaños y componentes que ya existen (`src/theme.ts`, `src/components.tsx`). No inventar estilos por pantalla.
- Nada de "recuadros estilo IA": no envolver información en cajas más claras con borde salvo donde ya existe y tiene sentido. Separar con espacio, jerarquía de texto y líneas finas.
- El movimiento acompaña, no decora: corto, igual en todos lados y solo donde comunica algo (se guardó, se está cargando, cambiaste de pestaña).

Para después, según cómo quede: expandir la review o la portada del anime al tocarla, en los lugares donde sume.

## Pendientes del refactor anterior

- Back: `GET /users/:id` usa una transacción para lecturas que pueden ir en paralelo (`Promise.all`).
- Back: agregar `busy_timeout` a la URL de SQLite para evitar "database is locked" con pedidos simultáneos.
- Front: invalidar solo lo afectado en lugar de limpiar toda la caché en cada escritura (se resuelve junto con la corrección 3).

## Para revisar

- Guardar perfil y favoritos son dos pedidos separados: puede quedar uno guardado y el otro no.
- La sección de reviews de amigos en la ficha depende de qué publicaciones ya estén cargadas.
- La ficha muestra "TV" y "Finalizado" fijos, aunque no correspondan al anime.
- El porcentaje mundial del mapa todavía se normaliza contra el país con más actividad.
- Decoradores de Aura: hoy son solo una vista previa local.
