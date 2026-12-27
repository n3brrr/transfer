# Mapa de features

Lectura rápida: qué hace cada feature, dónde está y de qué depende. La tabla dice de qué depende hoy cada una; las reglas de más abajo, qué se le permite. `pnpm lint` comprueba las reglas (chequeo de arquitectura). Lo que no tiene tests unitarios lo recorre el e2e (`tests/e2e/`).

| feature               | qué hace                                                                                                         | carpeta                              | tests                                                             | dependencias                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------- |
| sala (emparejar)      | Crear y unirse a una sala con token, QR, señalización y conexión WebRTC. Guarda el estado compartido de la sala. | `client/src/sala/`, `server/sala/`   | `rooms`, `mensajes`, `lista-compartida`                           | `shared/*`, `transferencia`, `portapapeles` |
| archivos              | Pantalla de la lista compartida de archivos: enviar, descargar, velocidad y tiempo restante.                     | `client/src/archivos/`               | sin unitarios                                                     | `sala`, `transferencia`                     |
| texto                 | Pantalla de textos compartidos, con resaltado de sintaxis (carga aparte).                                        | `client/src/texto/`                  | sin unitarios                                                     | `sala`, `transferencia`, `portapapeles`     |
| app (cáscara)         | Arranque, navegación entre pantallas, cabecera con pestañas y aviso en el título.                                | `client/src/app/`                    | sin unitarios                                                     | `sala`, `archivos`, `texto`                 |
| transferencia (motor) | Trocear y recomponer, control de flujo, escritura a disco, validación de entrada, formatos y miniaturas.         | `client/src/transferencia/`          | `chunker`, `enviar-archivo`, `guardar-archivo`, `validar-entrada` | `shared/*`                                  |
| portapapeles          | Copiar texto al portapapeles con respaldo.                                                                       | `client/src/portapapeles/`           | sin unitarios                                                     | ninguna                                     |
| servidor (sala)       | Salas con token y caducidad; límite de intentos por IP.                                                          | `server/sala/`                       | `rooms`, `limite-intentos`                                        | `shared/*`                                  |
| servidor (entrada)    | HTTP estático, `/health`, WebSocket `/ws`, CSP.                                                                  | `server/index.ts`                    | `servidor`                                                        | `server/sala`, `shared/*`                   |
| protocolo y token     | Contrato de mensajes y generación/normalización de tokens. Lo usan cliente y servidor.                           | `shared/protocolo/`, `shared/token/` | `token`, `mensajes`                                               | ninguna                                     |

## Reglas de dependencia

- `app` puede usar cualquier feature.
- `archivos` y `texto` usan `sala`, `transferencia` y `portapapeles`. No usan otra feature.
- `sala` usa `transferencia`, `portapapeles` y `shared`. No usa `archivos` ni `texto`.
- `transferencia` no usa features; solo `shared`.
- Ninguna feature importa de `app`.
- El servidor no importa nada de `client/`. El cliente no importa nada de `server/`.

## Dónde mirar primero

- Cambiar cómo se empareja: `client/src/sala/` y `server/sala/salas.ts`.
- Cambiar el formato de los mensajes: `shared/protocolo/protocol.ts`.
- Cambiar cómo se envían o reciben archivos: `client/src/transferencia/transferencia.ts`.
- Cambiar validación de lo que llega del otro lado: `client/src/transferencia/validar-entrada.ts`.
