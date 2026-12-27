import type { PeerMsg } from '../../../shared/protocolo/protocol'
import {
  newSend,
  sendFile,
  stopSend,
  type Send,
} from '../transferencia/transferencia'
import type { Progreso } from './progreso'

type Opciones = {
  canal(): RTCDataChannel
  post(m: PeerMsg): void
  progreso: Progreso
  avisar(texto: string): void
}

// Envía, uno a uno, los archivos propios que va pidiendo el otro dispositivo
export function crearEnvios({ canal, post, progreso, avisar }: Opciones) {
  const mine = new Map<string, File>() // archivos propios: nunca se copian a memoria
  let queue: string[] = []
  const offsets = new Map<string, number>() // desde dónde enviar cada archivo pedido
  const sends = new Map<string, Send>() // envíos que aún esperan su última confirmación
  let sending = false

  const finish = (id: string, s: Send) => {
    if (sends.get(id) !== s) return
    sends.delete(id)
    progreso.quitar(id)
  }

  // Para un envío (en cola o en marcha). Devuelve true si había algo que parar.
  const parar = (id: string): boolean => {
    const was = queue.includes(id) || sends.has(id)
    queue = queue.filter((q) => q !== id)
    offsets.delete(id)
    const s = sends.get(id)
    if (s) {
      stopSend(s)
      finish(id, s)
    }
    progreso.quitar(id)
    return was
  }

  const pump = async () => {
    if (sending) return
    while (queue.length) {
      const id = queue.shift()!
      const file = mine.get(id)
      if (!file) {
        post({ t: 'file-cancel', id })
        progreso.quitar(id)
        continue
      }
      const offset = offsets.get(id) ?? 0
      offsets.delete(id)
      const s = newSend()
      s.acked = offset
      sends.set(id, s)
      sending = true
      progreso.poner(id, {
        direction: 'out',
        fraction: file.size ? offset / file.size : 0,
        state: 'active',
      })
      try {
        if (await sendFile(canal(), id, file, s, offset)) {
          s.done = true
          if (s.acked >= file.size) finish(id, s) // si no, espera su última confirmación
        } else {
          finish(id, s)
        }
      } catch {
        finish(id, s)
        if (canal().readyState === 'open') {
          // el canal sigue vivo: no se pudo leer el archivo (movido, borrado o cambiado)
          post({ t: 'file-cancel', id })
          avisar(`No se pudo leer «${file.name}»`)
        }
      } finally {
        sending = false
      }
    }
  }

  return {
    ofrecer: (id: string, file: File) => void mine.set(id, file),
    retirar(id: string) {
      mine.delete(id)
      parar(id)
    },
    ofrece: (id: string) => mine.has(id),
    parar,
    // file-request: el otro dispositivo pide un archivo, quizá desde donde se quedó
    pedido(id: string, offset = 0) {
      const file = mine.get(id)
      if (!file) return post({ t: 'file-cancel', id })
      if (queue.includes(id) || sends.has(id)) return
      if (!Number.isInteger(offset) || offset < 0 || offset > file.size)
        return post({ t: 'file-cancel', id })
      offsets.set(id, offset)
      queue.push(id)
      progreso.poner(id, {
        direction: 'out',
        fraction: file.size ? offset / file.size : 0,
        state: 'queued',
      })
      void pump()
    },
    // file-ack: el otro dispositivo ha escrito `received` bytes
    confirmado(id: string, received: number) {
      const s = sends.get(id)
      const file = mine.get(id)
      if (!s || !file || received <= s.acked || received > file.size) return
      s.acked = received
      s.wake?.()
      if (s.done && s.acked >= file.size) finish(id, s)
      else progreso.avanzar(id, file.size ? s.acked / file.size : 1)
    },
    // Se pierde el canal: se para todo. Devuelve true si había algo en marcha.
    perder(): boolean {
      const habia = sends.size > 0 || queue.length > 0
      queue = []
      offsets.clear()
      for (const [id, s] of [...sends]) {
        stopSend(s)
        finish(id, s)
      }
      return habia
    },
  }
}
