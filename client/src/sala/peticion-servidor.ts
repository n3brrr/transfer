import type { FromServer, ToServer } from '../../../shared/protocolo/protocol'
import { connectSignaling, type Signaling } from './senalizacion'

const RESPUESTA_MS = 8000 // tiempo máximo para que el servidor conteste

type Avisos = {
  exito(m: FromServer, s: Signaling): void
  espera(): void // el creador tiene que aceptar
  senal(m: FromServer): void // señal que llega antes de la respuesta
  // Una vez contestada, la conexión sigue abierta:
  mensaje(m: FromServer, s: Signaling): void
  caida(s: Signaling): void
}

export type Peticion = {
  resultado: Promise<string | null> // null si va bien, o el código de error
  cancelar(): void // el usuario se arrepiente mientras espera: el resultado es 'cancelado'
  cerrar(): void
}

// Abre una conexión con el servidor para crear o unirse a una sala y espera su primera respuesta (`esperado`)
export function pedirAlServidor(
  mensaje: ToServer,
  esperado: 'created' | 'joined',
  avisos: Avisos,
): Peticion {
  const s = connectSignaling()
  let cancelada = false
  const resultado = new Promise<string | null>((resolve) => {
    let respondido = false
    const fin = (r: string | null) => {
      if (respondido) return
      respondido = true
      clearTimeout(tRespuesta)
      resolve(r)
    }
    const tRespuesta = window.setTimeout(() => {
      fin('sin_conexion')
      s.close()
    }, RESPUESTA_MS)
    s.onClose(() => {
      if (respondido) avisos.caida(s)
      else fin(cancelada ? 'cancelado' : 'sin_conexion') // si la retiró el usuario, no es un fallo
    })
    s.on((m) => {
      if (respondido) {
        avisos.mensaje(m, s)
      } else if (m.t === 'error') {
        fin(m.code)
        s.close()
      } else if (m.t === 'pending') {
        // El creador puede tardar más que RESPUESTA_MS (el servidor corta a los ~60 s)
        clearTimeout(tRespuesta)
        avisos.espera()
      } else if (m.t === 'signal') {
        avisos.senal(m)
      } else if (m.t === esperado) {
        avisos.exito(m, s)
        fin(null)
      }
    })
    s.send(mensaje)
  })
  return {
    resultado,
    cancelar() {
      cancelada = true
      s.send({ t: 'leave' })
      s.close()
    },
    cerrar: () => s.close(),
  }
}
