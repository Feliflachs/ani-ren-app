# Ani-Ren — frontend

App Expo SDK 58, React Native y TypeScript con Expo Router. Consume la API del repositorio hermano `ani-ren-backend`.

## Ejecutar

Usar Node.js 22.x, igual que el backend.

1. `npm.cmd ci`
2. Copiar `.env.example` a `.env.local` y configurar `EXPO_PUBLIC_API_URL` terminada en `/api`.
3. Levantar el backend según su [README](../ani-ren-backend/README.md).
4. `npm.cmd start`; `w` para web o Expo Go (SDK 58) en el teléfono.

URL según dónde corre la app: web `http://localhost:3000/api`, emulador Android `http://10.0.2.2:3000/api`, teléfono físico la IP LAN de la computadora. El origen web tiene que estar en `CORS_ORIGINS` del backend.

## Documentación

- [ARQUITECTURA.md](ARQUITECTURA.md): cómo está armada la app y por qué.
- [PLAN_FINAL.md](PLAN_FINAL.md): correcciones para el final y pendientes.
- [API.md](../ani-ren-backend/API.md): contrato HTTP.
- [assets/FUENTES.md](assets/FUENTES.md): origen de imágenes y fuentes.

## Comprobar

~~~powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
~~~

`tests/session.integration.cjs`, `tests/remote.integration.cjs` y `tests/browser.integration.cjs` no entran en `npm test`: necesitan el backend y se corren aparte con `node`.
