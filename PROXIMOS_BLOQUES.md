# Pendientes y decisiones de Ani-Ren

Consolidado el 4/11/2026. Funcionamiento implementado: [mapa de flujos](MAPA_FLUJOS_APP.md). Este archivo conserva decisiones y pendientes; no duplica contratos ni resultados históricos de pruebas.

## Trabajo actual

Analizar cada flujo desde su acción en pantalla hasta la respuesta y su presentación. Los hallazgos técnicos están en la sección 10 del mapa. Se retiraron la petición frontend de reparto y los campos de personajes/voces de la consulta a AniList, conservando identidad/enlaces usados para streaming y sinopsis. No requiere migrar SQLite.

## Acuerdos que hay que preservar

- Mantener el diseño visual existente. Reglas y proveedores externos en backend; el frontend consume nuestra API.
- Para ti excluye publicaciones propias y de seguidos. Descubrir usa relevancia temporal de la comunidad, sin afinidad de géneros; excluye vistos. Reglas detalladas en [REGLAS_SOCIALES](../ani-ren-backend/docs/REGLAS_SOCIALES.md).
- Recompensas de Aura automáticas y únicas. Antes de implementar personalización o cambiar el balance, revisar con el usuario puntos/umbrales: señaló que cinco animes permitían subir demasiado rápido. No inventar valores nuevos.
- Mapa/tops ya usan una contribución vigente por usuario/anime, con país y fecha del voto vigente. Sin país queda separado, sin heredar ubicaciones históricas. Queda pendiente el porcentaje de participación sobre el total mundial del anime elegido: la intensidad/popularidad aún normaliza contra el país máximo.
- Consultar una ficha o elegir país para streaming no crea un visto ni cambia el país de valoraciones previas. No enviar coordenadas a nuestra API.
- Si se agrega imagen, será opcional en posteos, no en reviews; borrar/reemplazar debe limpiar archivos y contemplar cargas abandonadas.
- Sugerencias al escribir: hasta cinco resultados con acceso directo a ficha y opción de ver todos; verificar implementación antes de dar por terminado.
- Evitar confirmaciones de éxito que exijan otro toque después de guardar/publicar. Mantener errores accionables y confirmaciones de acciones destructivas.

## Pendientes de producto y verificación

- Completar el porcentaje mundial del mapa. La deduplicación por usuario/anime ya está implementada; conservar el historial de reviews y valoraciones.
- Revisar guardado parcial de perfil/favoritos, descrito en el mapa. El falso fallo de guardado por estadísticas posteriores ya se corrigió: las mutaciones confirmadas no dependen de esa consulta auxiliar.
- Probar en teléfono permisos, ubicación apagada, cambio manual de país, pérdida de red, reintentos, múltiples cuentas y cobertura de sinopsis castellana. OVA/ONA o coincidencias ambiguas pueden conservar texto original.
- Cámara/galería para avatar, subida binaria, desbloqueo y equipamiento de decoradores: aún pendientes. El catálogo de avatares sí existe.
- Compartir publicaciones, listas y fichas: definir enlaces y presentación. Noticias editoriales y reviews profesionales quedan para después.
- Ya existen scripts seed:demo, seed:world, seed:popular y seed:social. Revisar si cubren una base pequeña accesible de prueba antes de agregar otra; no afirmar que no hay datos de demostración. Conservar cuentas personales y evitar resetear la base.
- Casos de prueba necesarios: más de una página de feed/comentarios, gustos diferentes, seguidores y no seguidos, valoraciones repetidas, cambio de país, ausencia de país, actividad reciente frente a histórica y una cuenta sin actividad.

## Fuera de este bloque

No se agregan reconocimiento de anime, noticias, nuevos gestos ni servicios pagos por esta revisión. Para futuros gestos continuos se había señalado Gesture Handler/Reanimated; no agregar manejadores por movimiento sin revisar su costo. No modificar secretos ni trasladar credenciales de proveedores al frontend.
