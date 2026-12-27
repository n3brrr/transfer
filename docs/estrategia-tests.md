# Estrategia de tests

Qué se prueba, qué no y por qué. Regla para decidir: **un test se escribe donde un fallo haría daño sin que nadie lo notara**. Si el fallo se ve al abrir la app, o el test solo repetiría el código, no se escribe.

Tres preguntas antes de añadir uno:

1. ¿Qué pasa si esto se rompe? Perder un archivo o abrir la sala a un extraño pesa más que un botón mal alineado.
2. ¿Se notaría sin test? Un color, sí. Un límite de intentos que deja de contar, no.
3. ¿El test sobrevive a una reescritura interna? Debe comprobar lo que ve quien usa el código, no cómo está hecho.

## Qué se prueba

| Qué                 | Test                                                      | Por qué                                                                                                                                    |
| ------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Salas               | `tests/rooms.test.ts`                                     | Deciden quién entra. Un fallo empareja a un extraño o echa a quien vuelve a tiempo. Dependen del reloj: a mano habría que esperar minutos. |
| Límites             | `tests/limite-intentos.test.ts`                           | Son la defensa contra adivinar códigos. Si dejan de contar, la app sigue funcionando y nadie se entera.                                    |
| Token               | `tests/token.test.ts`                                     | Lo que teclea una persona (minúsculas, espacios, guiones) tiene que valer.                                                                 |
| Validación          | `tests/validar-entrada.test.ts`, `tests/mensajes.test.ts` | Es la frontera con un dispositivo no fiable: nombres engañosos, tipos ejecutables, tamaños imposibles.                                     |
| Lista compartida    | `tests/lista-compartida.test.ts`                          | El otro dispositivo no puede tocar mis entradas ni llenar la memoria.                                                                      |
| Troceado            | `tests/chunker.test.ts`                                   | Un byte perdido corrompe el archivo sin avisar. Se prueban los tamaños alrededor de cada límite (0, 64 KB, 2 MB).                          |
| Envío por bloques   | `tests/enviar-archivo.test.ts`                            | El control de flujo solo se nota con archivos grandes o redes lentas.                                                                      |
| Guardado en carpeta | `tests/guardar-archivo.test.ts`                           | Pisar un archivo del usuario no tiene vuelta atrás.                                                                                        |
| Servidor            | `tests/servidor.test.ts`                                  | Servidor real por HTTP y WebSocket: rutas fuera de la carpeta, origen ajeno y nada de señales antes de aceptar.                            |

## E2E con dos navegadores

`pnpm test:e2e` abre dos procesos de Chromium, un PC y un móvil de 360 px, y los conecta por WebRTC real a través del servidor real y con la web compilada. Es la única forma de probar la negociación, el estado de la sala y las pantallas juntas. Son pocos y cada uno recorre un flujo completo (`tests/e2e/transferir.spec.ts`):

- Archivos en los dos sentidos, comparados por hash; uno de 20 MB para forzar el control de flujo.
- Varios archivos en cola, cancelar y volver a pedir. Soltar y pegar archivos.
- Reanudar tras un corte y avisar si el otro dispositivo desaparece.
- Textos: compartir, editar y quitar. El HTML recibido se ve como texto.
- Arrepentirse, rechazar a un dispositivo, recargar la página y salir.

Además, cualquier error en la consola, también los de la CSP, hace fallar el test.

Límites conocidos:

- Solo Chromium. Safari y Firefox se comprueban a mano.
- Caben 10 salas por minuto (límite del servidor): los 9 tests actuales dejan sitio para uno más antes de repartirlos.
- Tarda unos 40 s, así que no está en `pnpm verify`. El CI lo ejecuta en cada PR, pero GitHub solo exige `test` para fusionar: hay que mirar el resultado de `e2e` antes.

## Qué no se prueba

| Qué                                            | Por qué no                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Textos, colores y maquetación                  | Cambian a menudo y el fallo se ve. Un test solo obligaría a cambiar dos sitios.                                    |
| `use-sala.ts` y los componentes, con unitarios | Habría que simular React, WebRTC y el disco: se probaría la simulación. Los cubre el e2e.                          |
| WebRTC con una `RTCPeerConnection` falsa       | Lo que falla de verdad es la negociación entre navegadores, y una falsa no la tiene.                               |
| `formatSize` y `formatEta`                     | Solo presentación: un error se ve y no rompe nada.                                                                 |
| Generador de QR                                | Comprobarlo bien exige un lector de QR, otra dependencia. Es código cerrado: se comprueba con un móvil si se toca. |
| Resaltado de sintaxis                          | Lo hace highlight.js, que ya tiene sus tests.                                                                      |
| Guardado con el diálogo del sistema            | El navegador no deja automatizarlo. Comparte la escritura con el guardado en carpeta, que sí se prueba.            |
| Docker, Caddy y DuckDNS                        | Dependen de la red de casa. Se comprueban con `docs/arranque.md`.                                                  |

## Cobertura

`pnpm test:coverage` la mide y deja el detalle en `coverage/`. **No hay un objetivo global**: subirlo empujaría a escribir tests de componentes que no protegen nada. Solo tienen mínimo los módulos delicados (`vitest.config.ts`): salas, límites, token, mensajes, validación y troceado.

El informe solo cuenta los unitarios (23 % de las líneas). Los e2e se midieron aparte una vez, el 27-12-2026: recorren el 75 % de las líneas del cliente, 66 % de `use-sala.ts` y 77 % de `App.tsx` (antes de dividirlos). No se mide en cada ejecución porque exigiría otra dependencia. Lo que queda fuera son sobre todo los mensajes de error y el portapapeles.

La cobertura dice qué líneas se ejecutan, no si el test detectaría un fallo. Por eso, al escribir un test, romper el código a propósito y ver que falla.

## Al añadir un test

- Un bug corregido deja un test que falla sin el arreglo.
- Tiempo inyectado (`new Rooms(() => now)`, `allowAttempt(ip, now)`), nunca esperas fijas.
- Nombres en inglés y por comportamiento: qué ocurre, no a qué función se llama.
