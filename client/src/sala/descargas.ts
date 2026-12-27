import type { PeerMsg } from '../../../shared/protocolo/protocol'
import type { Destination, Download } from '../transferencia/transferencia'
import type { FileItem } from './lista-compartida'
import type { Progreso } from './progreso'

const RESUME_WAIT_MS = 2 * 60_000 // lo descargado a medias se guarda tanto tiempo esperando al otro dispositivo

// Descarga pedida y en espera de turno. Si estuvo cortada, `dl` conserva lo ya escrito (`offset` bytes).
type Queued = {
  item: FileItem
  dest: Destination
  dl: Download | null
  offset: number
}
// Descarga cortada: espera a que el otro dispositivo vuelva a anunciar el archivo
type Paused = Queued & { ready: Promise<void>; timer: number }

// Descarga en curso (solo hay una a la vez; el resto espera en `wanted`)
type Active = {
  id: string
  item: FileItem
  dest: Destination
  dl: Download | null // null mientras se prepara el destino
  offset: number // bytes que ya tenía al empezar (reanudación)
  started: boolean // ya llegó file-start: los bloques binarios son suyos
  ending: boolean // ya llegó file-end: se está guardando y ya no se puede cancelar
  why: string | null // motivo si se canceló mientras se preparaba
}

type Opciones = {
  post(m: PeerMsg): void
  progreso: Progreso
  avisar(texto: string): void
}

export type Descargas = ReturnType<typeof crearDescargas>

// Recibe archivos: una descarga activa y las demás esperando turno, con su destino ya elegido
export function crearDescargas({ post, progreso, avisar }: Opciones) {
  const wanted = new Map<string, Queued>()
  const paused = new Map<string, Paused>()
  let current: Active | null = null

  // Avisa de por qué se descartó algo y, si el archivo vacío no se pudo borrar, de que lo borre el usuario
  const settle = (
    why: string | null,
    cleaning: Promise<boolean>,
    name: string,
  ) => {
    void cleaning.then((clean) => {
      const text = [
        why,
        clean
          ? null
          : `Si ha quedado un archivo «${name}» vacío o incompleto en tu carpeta, bórralo a mano.`,
      ].filter(Boolean)
      if (text.length) avisar(text.join(' '))
    })
  }

  // Lo que queda por hacer con una descarga que no va a terminar: borrar lo parcial
  const discardQueued = (q: Queued) => (q.dl ? q.dl.abort() : q.dest.discard())

  // Empieza la siguiente descarga en cola, si no hay otra en marcha
  const next = () => {
    if (current) return
    const first = wanted.entries().next()
    if (first.done) return
    const [id, { item, dest, dl, offset }] = first.value
    wanted.delete(id)
    const c: Active = {
      id,
      item,
      dest,
      dl: null,
      offset,
      started: false,
      ending: false,
      why: null,
    }
    current = c
    progreso.poner(id, {
      direction: 'in',
      fraction: item.size ? offset / item.size : 0,
      state: 'active',
    })

    const request = (d: Download) => {
      c.dl = d
      post(
        offset > 0
          ? { t: 'file-request', id, offset }
          : { t: 'file-request', id },
      )
    }
    if (dl) return request(dl) // reanudación: el destino ya está abierto

    // Los avisos buscan la descarga por id: la misma sigue valiendo tras una pausa
    const onWritten = (written: number) => {
      if (current?.id !== id) return
      post({ t: 'file-ack', id, received: written })
      progreso.avanzar(id, item.size ? written / item.size : 1)
    }
    const onError = () => {
      const why = `No se pudo guardar «${item.name}»`
      if (current?.id === id) endActive(current, why, true)
      else dropPaused(id, why)
    }

    dest.start(onWritten, onError).then(
      (d) => {
        if (current !== c) return settle(c.why, d.abort(), item.name) // se canceló mientras tanto
        request(d)
      },
      () => {
        if (current !== c) return settle(c.why, dest.discard(), item.name)
        current = null
        progreso.quitar(id)
        settle(
          'No se pudo abrir el destino del archivo',
          dest.discard(),
          item.name,
        )
        next()
      },
    )
  }

  // Termina mal la descarga activa: se descarta lo parcial y empieza la siguiente
  const endActive = (c: Active, why: string | null, tell: boolean) => {
    if (current !== c || c.ending) return
    current = null
    progreso.quitar(c.id)
    if (tell) post({ t: 'file-cancel', id: c.id })
    if (c.dl) settle(why, c.dl.abort(), c.item.name)
    else c.why = why
    next()
  }

  // Descarta una descarga pausada (el otro no vuelve, error de escritura o la cancela el usuario)
  const dropPaused = (id: string, why: string | null) => {
    const p = paused.get(id)
    if (!p) return
    paused.delete(id)
    clearTimeout(p.timer)
    progreso.quitar(id)
    settle(why, discardQueued(p), p.item.name)
  }

  // Deja una descarga en pausa conservando lo ya escrito. `flush` da los bytes escritos tras vaciar lo pendiente.
  const pause = (id: string, q: Queued, flush: Promise<number>) => {
    const p: Paused = {
      ...q,
      ready: Promise.resolve(),
      timer: window.setTimeout(
        () =>
          dropPaused(
            id,
            `El otro dispositivo no volvió: se descartó «${q.item.name}»`,
          ),
        RESUME_WAIT_MS,
      ),
    }
    paused.set(id, p)
    progreso.poner(id, {
      direction: 'in',
      fraction: progreso.fraccion(id),
      state: 'paused',
    })
    p.ready = flush.then((written) => {
      if (paused.get(id) !== p) return
      if (written < 0)
        return dropPaused(id, `No se pudo guardar «${q.item.name}»`)
      p.offset = written
      progreso.poner(id, {
        direction: 'in',
        fraction: q.item.size ? written / q.item.size : 1,
        state: 'paused',
      })
    })
  }

  // El otro dispositivo ha vuelto a anunciar el archivo: la descarga sigue donde se quedó
  const resume = async (id: string, p: Paused) => {
    await p.ready
    if (paused.get(id) !== p) return
    paused.delete(id)
    clearTimeout(p.timer)
    wanted.set(id, {
      item: p.item,
      dest: p.dest,
      dl: p.dl,
      offset: p.offset,
    })
    progreso.poner(id, {
      direction: 'in',
      fraction: p.item.size ? p.offset / p.item.size : 1,
      state: 'queued',
    })
    next()
  }

  // Quita una descarga (en cola, activa o pausada) sin avisar al otro lado
  const quitar = (id: string, why: string | null) => {
    const w = wanted.get(id)
    if (w) {
      wanted.delete(id)
      progreso.quitar(id)
      settle(why, discardQueued(w), w.item.name)
    } else if (current?.id === id) {
      endActive(current, why, false)
    } else {
      dropPaused(id, why)
    }
  }

  return {
    tiene: (id: string) =>
      wanted.has(id) || paused.has(id) || current?.id === id,
    hayPausadas: () => paused.size > 0,
    // Apunta una descarga con su destino ya elegido. Empieza al llamar a `siguiente`.
    encolar(item: FileItem, dest: Destination) {
      wanted.set(item.id, { item, dest, dl: null, offset: 0 })
      progreso.poner(item.id, { direction: 'in', fraction: 0, state: 'queued' })
    },
    siguiente: next,
    // El destino elegido ya no sirve (el archivo o la conexión se fueron mientras tanto)
    descartar: (dest: Destination, name: string) =>
      settle(null, dest.discard(), name),
    quitar,
    // La cancela el usuario. Devuelve false si no había ninguna descarga con ese id.
    cancelar(id: string): boolean {
      if (current?.id === id) endActive(current, null, true)
      else if (wanted.has(id) || paused.has(id)) quitar(id, null)
      else return false
      return true
    },
    // file-add: si había una descarga pausada de este archivo, continúa; si ya no es el mismo, se descarta
    anunciado(id: string, name: string, size: number) {
      const p = paused.get(id)
      if (!p) return
      if (p.item.name === name && p.item.size === size) void resume(id, p)
      else
        dropPaused(
          id,
          `«${p.item.name}» cambió en el otro dispositivo: se descartó lo descargado`,
        )
    },
    // file-start
    empieza(id: string) {
      const c = current
      if (c && c.id === id && c.dl && !c.started && !c.ending) c.started = true
      else post({ t: 'file-cancel', id }) // no lo esperaba: que el emisor pare
    },
    bloque(data: ArrayBuffer) {
      const c = current
      if (!c?.started || !c.dl) return // bloques de algo que ya no se espera
      try {
        c.dl.push(data)
      } catch {
        endActive(
          c,
          `El otro dispositivo envió datos fuera de lo permitido en «${c.item.name}»`,
          true,
        )
      }
    },
    // file-end
    termina(id: string) {
      const c = current
      if (!c || c.id !== id || !c.started || !c.dl) return
      c.started = false
      c.ending = true
      c.dl.end().then(
        () => {
          if (current !== c) return
          current = null
          progreso.quitar(c.id)
          next()
        },
        () => {
          c.ending = false
          endActive(
            c,
            `No se pudo guardar «${c.item.name}»: llegó incompleto`,
            true,
          )
        },
      )
    },
    // Se pierde el canal: las descargas quedan en pausa a la espera de que el otro dispositivo vuelva
    // (`final`: se sale de la sala, nada que esperar y se descarta todo). Devuelve true si había algo en marcha.
    perder(final: boolean): boolean {
      const c = current
      const habia = (c !== null && !c.ending) || wanted.size > 0
      for (const [id, w] of [...wanted]) {
        wanted.delete(id)
        if (final) {
          progreso.quitar(id)
          settle(null, discardQueued(w), w.item.name)
        } else {
          pause(id, w, Promise.resolve(w.offset))
        }
      }
      if (c && !c.ending) {
        if (c.dl && !final) {
          current = null
          pause(
            c.id,
            { item: c.item, dest: c.dest, dl: c.dl, offset: c.offset },
            c.dl.pause(),
          )
        } else {
          endActive(c, null, false)
        }
      }
      if (final) for (const id of [...paused.keys()]) dropPaused(id, null)
      return habia
    },
  }
}
