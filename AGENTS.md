# Transferir

Web app personal para pasar archivos y textos entre 2 dispositivos emparejados con un token. Los datos van directos por WebRTC; el servidor solo reenvía señalización y no guarda nada.

## Verificación y comandos

- **Comando único:** `pnpm verify` (tipos, formato, ESLint, arquitectura, tests y builds). Ejecutarlo antes de cada commit.
- Por partes: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e` (dos navegadores; fuera de `verify`), `pnpm build`, `pnpm build:server`.
- Desarrollo: `pnpm dev:server` (puerto 8080) y `pnpm dev:client` (Vite con proxy de `/ws`). `pnpm start` sirve `client/dist` tras `pnpm build`.
- Gestor: **pnpm**. Nunca `npm` ni `yarn`. Nada global sin preguntar.

## Dónde mirar

| Si vas a tocar o necesitas                     | Abre                       |
| ---------------------------------------------- | -------------------------- |
| Dónde vive una feature y de qué puede depender | `docs/feature-map.md`      |
| Una decisión de diseño y su porqué             | `docs/architecture.md`     |
| Tareas pendientes y cambios respecto al plan   | `docs/plan.md`             |
| Git, commits y reglas completas de trabajo     | `docs/flujo-de-trabajo.md` |
| Tests: qué merece uno y qué no                 | `docs/estrategia-tests.md` |
| Red, tokens, CSP o entrada no fiable           | `docs/seguridad.md`        |
| Reproducir un bug, verificar o depurar         | `docs/runbooks/`           |
| Arrancarlo en casa                             | `docs/arranque.md`         |

## Reglas imprescindibles

- **Plan:** seguir `docs/plan.md` en orden. Una tarea a la vez. Marcar `- [x]` en el mismo commit.
- **Alcance:** tocar solo los archivos de la tarea, con rutas exactas. No renombrar ni mover sin aprobación. Ante una decisión que falta o un fallo repetido: parar y preguntar.
- **Dependencias:** no añadir ninguna que no esté en el plan sin preguntar.
- **Git:** cada cambio va en su rama de trabajo, creada desde `main` actualizada, y vuelve por PR a `main`. Nunca commit directo en `main`; el merge solo lo decide el usuario. Añadir archivos por ruta, nunca `git add .` ni `git add -A`. Conventional Commits en español, máximo 72 caracteres. Push tras verificar.
- **Temporales:** scripts y pruebas en `tmp/` (ignorado por git). Vaciarla antes del commit.
- **Tests:** van en `tests/`, nunca junto al código. Qué merece un test y qué no: `docs/estrategia-tests.md`.
- **Entrada no fiable:** lo que llega del otro dispositivo se valida siempre (`client/src/transferencia/validar-entrada.ts`). Mensajes nuevos: añadir el tipo en `shared/protocolo/protocol.ts` y validarlo al recibir.
- **Privacidad:** el servidor no guarda ni registra contenido. No loguear tokens completos. Secretos solo en `.env`.
- **Red:** el puerto 443 es solo para la red de casa. Nunca redirigir puertos ni usar DMZ/UPnP (`docs/seguridad.md`).
- **Interfaz:** textos en español y cortos. Colores solo del tema. Debe verse bien a 360 px. `localStorage` y `sessionStorage` siempre dentro de `try/catch`.
- **Código:** lo más simple posible. Componentes `PascalCase.tsx`; módulos `.ts` en kebab-case.
- **Política de seguridad:** si se añade al cliente algo que cargue recursos externos o estilos en línea, ajustar la CSP en `server/index.ts`.
- **README:** `README.md` (inglés) y `README.es.md` (español) se cambian juntos.
