# Plan para el final

Se trabaja en la rama `correcciones-final` de los dos repos. `main` queda igual a lo entregado.

## Correcciones pedidas

1. **Login automático después de registrarse.** Hoy `app/login/crear-cuenta.tsx` muestra "cuenta creada" y vuelve a `/login` a los 3 segundos.
2. **Botón para ver la contraseña** en login y registro.
3. **Feedback inmediato (optimistic updates) en toda acción asincrónica.** Like, visto, watchlist, favorito, seguir, like de listas, comentar, etc. La UI cambia al instante y bloquea el doble toque; si el backend falla, se revierte y se avisa. Hoy `store.mutate()` espera la respuesta y después recarga todas las consultas.

## Pendientes del refactor anterior

- Back: `GET /users/:id` usa una transacción para lecturas que pueden ir en paralelo (`Promise.all`).
- Back: agregar `busy_timeout` a la URL de SQLite para evitar "database is locked" con pedidos simultáneos.
- Front: invalidar solo lo afectado en lugar de limpiar toda la caché en cada escritura (se resuelve junto con la corrección 3).
- Front: `src/components.tsx` tiene más de 1.100 líneas; conviene dividirlo por tema.

## Para revisar

- Guardar perfil y favoritos son dos pedidos separados: puede quedar uno guardado y el otro no.
- La sección de reviews de amigos en la ficha depende de qué publicaciones ya estén cargadas.
- La ficha muestra "TV" y "Finalizado" fijos, aunque no correspondan al anime.
- El porcentaje mundial del mapa todavía se normaliza contra el país con más actividad.
- Decoradores de Aura: hoy son solo una vista previa local.
