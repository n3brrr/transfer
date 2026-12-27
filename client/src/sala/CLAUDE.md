# sala (cliente)

Propósito: emparejar dos dispositivos con un token, negociar WebRTC y mantener la lista compartida de archivos y textos. Es el núcleo del cliente: `use-sala.ts` lo usan `archivos` y `texto`.

Quién hace qué:

- `use-conexion.ts`: máquina de estados de crear, unirse, reconectar y salir. `peticion-servidor.ts`: una petición al servidor hasta su primera respuesta.
- `conexion-webrtc.ts`: abre el canal directo. `senalizacion.ts`: el WebSocket.
- `use-sala.ts`: con el canal abierto, reparte cada mensaje entre `lista-compartida.ts` (qué hay y qué puede tocar el otro), `descargas.ts`, `envios.ts`, `progreso.ts` y `latido.ts`. `pedir-descargas.ts` elige dónde guardar.

Invariantes:

- Quien se une ofrece (`createOffer`); quien espera responde. No invertir los papeles.
- El estado de la sala vive en `use-sala.ts` y los módulos que crea. Las pantallas solo pintan lo que devuelve; no duplicar estado en ellas.
- Las rutas de salida (`senalizacion.ts`, `conexion-webrtc.ts`) no deben importar de `archivos/` ni `texto/`.

Trampas conocidas:

- Con la red caída, `canal.close()` no termina y su evento `close` no llega. `conexion-webrtc.ts` cierra la conexión entera y emite el evento a mano.
- Un mensaje del canal puede llegar antes de que la UI esté lista: no asumir orden entre señalización y datos.
- `nombre-dispositivo.ts` guarda el nombre en `localStorage` (dentro de `try/catch`) y lo limpia con `sanitizeDeviceName`. El nombre del otro dispositivo llega por el canal: también se sanea antes de mostrarlo.
- `mensajes.ts` no guarda nada: `parseMsg` valida cada mensaje del otro lado y descarta el que no conoce. Un mensaje nuevo necesita su caso ahí.
- Los tokens completos no se registran en consola ni en logs.
