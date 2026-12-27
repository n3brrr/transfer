import { keepAwake } from '../transferencia/transferencia'

// Un archivo que está subiendo o bajando (clave = id del archivo). `paused`: descarga cortada que continuará si el otro vuelve.
// `rate`: fracción del archivo que avanza por segundo (media suavizada); sirve para la velocidad y el tiempo restante.
export type Transfer = {
  direction: 'in' | 'out'
  fraction: number
  state: 'queued' | 'active' | 'paused'
  rate?: number
}

const RATE_SAMPLE_MS = 500 // cada cuánto se mide la velocidad
const REDRAW_MS = 100 // el progreso se redibuja como mucho cada tanto

export type Progreso = ReturnType<typeof crearProgreso>

// Lleva la cuenta de las transferencias y avisa a la pantalla con `pintar`, como mucho cada REDRAW_MS.
// Mientras haya alguna, mantiene la pantalla encendida.
export function crearProgreso(
  pintar: (transfers: Record<string, Transfer>) => void,
) {
  const transfers: Record<string, Transfer> = {}
  const samples: Record<string, { at: number; fraction: number }> = {} // última medida de velocidad de cada transferencia
  let lastDraw = 0
  let drawTimer = 0
  let releaseAwake: (() => void) | null = null
  let hiddenBusy = false // la pestaña estuvo oculta con una transferencia en marcha

  const busy = () => Object.keys(transfers).length > 0

  const draw = () => {
    lastDraw = performance.now()
    drawTimer = 0
    pintar({ ...transfers })
  }

  // Cambio de estado (empieza, termina, cambia de cola): se pinta ya y se ajusta la pantalla encendida
  const changed = () => {
    clearTimeout(drawTimer)
    draw()
    if (busy() && !releaseAwake) releaseAwake = keepAwake()
    else if (!busy() && releaseAwake) {
      releaseAwake()
      releaseAwake = null
    }
    if (busy() && document.visibilityState === 'hidden') hiddenBusy = true
  }

  return {
    fraccion: (id: string) => transfers[id]?.fraction ?? 0,
    poner(id: string, t: Transfer) {
      transfers[id] = t
      delete samples[id] // cambio de estado: la velocidad se vuelve a medir desde aquí
      changed()
    },
    quitar(id: string) {
      delete samples[id]
      if (id in transfers) {
        delete transfers[id]
        changed()
      }
    },
    avanzar(id: string, fraction: number) {
      const t = transfers[id]
      if (!t) return
      let rate = t.rate
      const now = performance.now()
      const prev = samples[id]
      if (!prev) samples[id] = { at: now, fraction }
      else if (now - prev.at >= RATE_SAMPLE_MS) {
        const instant = (fraction - prev.fraction) / ((now - prev.at) / 1000)
        rate = rate === undefined ? instant : rate * 0.7 + instant * 0.3
        samples[id] = { at: now, fraction }
      }
      transfers[id] = { ...t, fraction, rate }
      if (!drawTimer)
        drawTimer = window.setTimeout(
          draw,
          Math.max(0, REDRAW_MS - (performance.now() - lastDraw)),
        )
    },
    // Llamar al cambiar la visibilidad: true si se vuelve a la pestaña tras tenerla oculta con algo en marcha
    volvioDeOculta(): boolean {
      if (document.visibilityState === 'hidden') {
        if (busy()) hiddenBusy = true
        return false
      }
      const volvio = hiddenBusy
      hiddenBusy = false
      return volvio
    },
    parar() {
      clearTimeout(drawTimer)
      drawTimer = 0
      releaseAwake?.()
      releaseAwake = null
    },
  }
}
