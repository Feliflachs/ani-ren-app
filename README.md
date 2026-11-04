# Ani-Ren — frontend

App Expo SDK 58, React Native y TypeScript, con navegación Expo Router. Consume la API del repositorio hermano ani-ren-backend para cuentas, catálogo, publicaciones, biblioteca, comunidad, Aura y estadísticas.

## Ejecutar

Usar Node.js 22.x (la misma versión requerida por el backend).

1. Instalar dependencias con npm.cmd ci.
2. Si todavía no existe .env, copiar .env.example y configurar EXPO_PUBLIC_API_URL terminada en /api.
3. Iniciar el backend siguiendo su [README](../ani-ren-backend/README.md).
4. Ejecutar npm.cmd start; usar w para web o Expo Go compatible con SDK 58 para teléfono.

La URL en web local puede ser http://localhost:3000/api; el emulador Android usa http://10.0.2.2:3000/api. En teléfono físico usar la IP LAN de la computadora. Configurar el origen web exacto en CORS_ORIGINS del backend.

## Código y documentación

- app/: rutas y pantallas; cinco tabs en app/(tabs)/.
- src/api/: transporte HTTP, sesión, adaptación de DTOs y caché remota.
- src/context/: hooks de sesión y acciones de dominio.
- src/data.ts: entidades remotas en memoria. src/mock.ts conserva datos históricos; no es la fuente activa de las pantallas.
- [Mapa de flujos](MAPA_FLUJOS_APP.md): recorrido de peticiones, endpoints, tablas, diagramas y hallazgos de revisión.
- [Pendientes y decisiones](PROXIMOS_BLOQUES.md): acuerdos de producto y verificaciones pendientes.
- [Contrato API](../ani-ren-backend/API.md): métodos, cuerpos, respuestas y reglas de servidor.
- [Fuentes de assets](assets/FUENTES.md): procedencia de recursos locales.

La sesión usa SecureStore en nativo y sessionStorage en web. La actividad persiste en el backend. La app comparte una columna de hasta 480 px en escritorio. Los decoradores de Aura todavía son una vista previa local.

## Comprobar

~~~powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
~~~

Las pruebas adicionales tests/session.integration.cjs y tests/remote.integration.cjs requieren dependencias del backend y bases aisladas; ejecutarlas explícitamente con node. La prueba tests/browser.integration.cjs tiene preparación propia que debe revisarse antes de correrla. No forman parte del glob de npm test. Para exportar los bundles usar npx expo export --platform all. Estos comandos no implican que se hayan ejecutado en esta revisión.
