const PING_MS = 5000 // un ping cada tanto
const DEAD_MS = 15_000 // sin ninguna señal del otro lado durante tanto tiempo, la conexión se da por muerta

// Latido: cualquier mensaje o bloque recibido cuenta como vida (`visto`); el ping solo asegura que haya algo cada PING_MS
export function iniciarLatido(
  channel: RTCDataChannel,
  ping: () => void,
  muerto: () => void,
) {
  let lastSeen = performance.now()
  let lastTick = lastSeen
  const timer = window.setInterval(() => {
    const now = performance.now()
    // Si el propio navegador congeló el temporizador (pestaña dormida), no es culpa del otro: se da otra oportunidad
    if (now - lastTick > 2 * DEAD_MS) lastSeen = now
    lastTick = now
    if (channel.readyState !== 'open') return
    if (now - lastSeen > DEAD_MS) muerto()
    else ping()
  }, PING_MS)
  return {
    visto: () => void (lastSeen = performance.now()),
    parar: () => clearInterval(timer),
  }
}
