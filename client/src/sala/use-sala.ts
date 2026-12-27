import { useCallback, useEffect, useRef, useState } from 'react'
import type { PeerMsg } from '../../../shared/protocolo/protocol'
import { randomId } from '../../../shared/token/token'
import { crearMiniatura } from '../transferencia/miniatura'
import { sanitizeDeviceName } from '../transferencia/validar-entrada'
import { replayEarly } from './conexion-webrtc'
import { crearDescargas } from './descargas'
import { crearEnvios } from './envios'
import { iniciarLatido } from './latido'
import {
  anuncio,
  conArchivoRemoto,
  conTextoRemoto,
  crearTextosEntrantes,
  sinRemoto,
  type FileItem,
  type TextItem,
} from './lista-compartida'
import { parseMsg, partirTexto } from './mensajes'
import {
  cargarNombre,
  guardarNombre,
  nombrePorDefecto,
} from './nombre-dispositivo'
import { crearPeticiones } from './pedir-descargas'
import { crearProgreso, type Transfer } from './progreso'

export type Sala = ReturnType<typeof useSala>

const AWAKE_NOTICE =
  'Mantén la pantalla encendida mientras dura la transferencia'

// Une el canal con lo que se ve: la lista compartida, las descargas y los envíos
export function useSala(channel: RTCDataChannel) {
  const [files, setFiles] = useState<FileItem[]>([])
  const [texts, setTexts] = useState<TextItem[]>([])
  const [connected, setConnected] = useState(channel.readyState === 'open')
  const [transfers, setTransfers] = useState<Record<string, Transfer>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [myName, setMyNameState] = useState(cargarNombre)
  const [peerName, setPeerName] = useState<string | null>(null) // null hasta que el otro dispositivo dice cómo se llama

  // Copias en refs: quien escucha el canal necesita ver el estado actual
  const channelRef = useRef(channel)
  const myNameRef = useRef(myName)
  const filesRef = useRef(files)
  const textsRef = useRef(texts)
  myNameRef.current = myName
  filesRef.current = files
  textsRef.current = texts
  const gone = useRef(false) // la sala se desmonta: no hay nada que reanudar

  // Se crea una sola vez y vive lo que la sala, aunque cambie el canal
  const [motor] = useState(() => {
    const post = (m: PeerMsg) => {
      const ch = channelRef.current
      if (ch.readyState === 'open') ch.send(JSON.stringify(m))
    }
    const progreso = crearProgreso(setTransfers)
    const comun = { post, progreso, avisar: setNotice }
    const descargas = crearDescargas(comun)
    return {
      post,
      progreso,
      descargas,
      envios: crearEnvios({ ...comun, canal: () => channelRef.current }),
      peticiones: crearPeticiones({
        descargas,
        archivos: () => filesRef.current,
        avisar: setNotice,
      }),
      textosEntrantes: crearTextosEntrantes(),
    }
  })

  // Declarado antes que el efecto del canal: al desmontar, su limpieza corre primero
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])

  useEffect(() => {
    const { post, descargas, envios, peticiones, textosEntrantes } = motor
    channelRef.current = channel
    setConnected(channel.readyState === 'open')

    // Se pierde el canal (o se cambia por otro); `final`: se sale de la sala
    const lost = (final: boolean) => {
      peticiones.invalidar()
      const bajaba = descargas.perder(final)
      const subia = envios.perder()
      textosEntrantes.vaciar()
      setFiles((prev) =>
        prev.map((f) =>
          f.mine || !f.available ? f : { ...f, available: false },
        ),
      ) // lo de los otros queda no disponible
      if (bajaba || subia)
        setNotice(
          descargas.hayPausadas()
            ? 'Transferencia interrumpida. Continuará si el otro dispositivo vuelve'
            : 'Transferencia interrumpida',
        )
    }

    const onOpen = () => setConnected(true)
    const onClose = () => {
      setConnected(false)
      lost(false)
    }

    const latido = iniciarLatido(
      channel,
      () => post({ t: 'ping' }),
      () => {
        channel.close()
        onClose()
      },
    )

    const onMessage = (e: MessageEvent) => {
      latido.visto()
      if (typeof e.data !== 'string')
        return descargas.bloque(e.data as ArrayBuffer)
      const m = parseMsg(e.data)
      if (!m) return

      switch (m.t) {
        case 'file-add':
          setFiles((prev) => conArchivoRemoto(prev, m))
          descargas.anunciado(m.id, m.name, m.size)
          break
        case 'file-remove':
          if (filesRef.current.some((f) => f.id === m.id && f.mine)) break
          setFiles((prev) => sinRemoto(prev, m.id))
          descargas.quitar(m.id, 'El otro dispositivo quitó el archivo')
          break
        case 'file-request':
          envios.pedido(m.id, m.offset)
          break
        case 'file-start':
          descargas.empieza(m.id)
          break
        case 'file-end':
          descargas.termina(m.id)
          break
        case 'file-ack':
          envios.confirmado(m.id, m.received)
          break
        case 'file-cancel': {
          // Como receptor: el otro lado no puede (o ya no quiere) enviarlo. Como emisor: el otro lado canceló.
          const why = 'La transferencia se canceló en el otro dispositivo'
          descargas.quitar(m.id, why)
          if (envios.parar(m.id)) setNotice(why)
          break
        }
        case 'text-add': {
          if (textsRef.current.some((t) => t.id === m.id && t.mine)) break // un id mío: no se toca
          const item = textosEntrantes.anadir(m)
          if (item) setTexts((prev) => conTextoRemoto(prev, item))
          break
        }
        case 'text-remove':
          textosEntrantes.olvidar(m.id)
          setTexts((prev) => sinRemoto(prev, m.id))
          break
        case 'hello':
          setPeerName(m.name || null)
          break
        case 'ping':
          post({ t: 'pong' })
          break
        case 'pong': // solo cuenta como señal de vida
          break
      }
    }

    channel.addEventListener('open', onOpen)
    channel.addEventListener('close', onClose)
    channel.addEventListener('message', onMessage)
    replayEarly(channel, onMessage) // lo que el otro dispositivo envió antes de que esta pantalla escuchara

    // Canal nuevo (o primera vez): el otro dispositivo necesita ver lo mío
    post({ t: 'hello', name: myNameRef.current })
    for (const f of filesRef.current) if (f.mine) post(anuncio(f))
    for (const t of textsRef.current)
      if (t.mine) partirTexto(t.id, t.format, t.content).forEach(post)

    return () => {
      channel.removeEventListener('open', onOpen)
      channel.removeEventListener('close', onClose)
      channel.removeEventListener('message', onMessage)
      latido.parar()
      lost(gone.current) // el canal se cambia (o se sale de la sala) antes de que llegue su evento close
    }
  }, [channel, motor])

  // Pantalla encendida: si la pestaña estuvo oculta durante una transferencia, se avisa al volver
  useEffect(() => {
    const { progreso } = motor
    const onVisibility = () => {
      if (progreso.volvioDeOculta()) setNotice(AWAKE_NOTICE)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      progreso.parar()
    }
  }, [motor])

  // ---------- Acciones de la pantalla ----------

  const setMyName = useCallback(
    (nuevo: string) => {
      const nombre = sanitizeDeviceName(nuevo) || nombrePorDefecto()
      guardarNombre(nombre)
      setMyNameState(nombre)
      motor.post({ t: 'hello', name: nombre })
    },
    [motor],
  )

  const addFiles = useCallback(
    (list: File[]) => {
      const added = list.map((file) => {
        const item: FileItem = {
          id: randomId(),
          name: file.name,
          size: file.size,
          mime: file.type || 'application/octet-stream',
          mine: true,
          available: true,
        }
        motor.envios.ofrecer(item.id, file)
        return { item, file }
      })
      setFiles((prev) => [...prev, ...added.map((a) => a.item)])
      for (const { item } of added) motor.post(anuncio(item))
      // La miniatura llega después, sin retrasar el anuncio: se actualiza la lista y se vuelve a anunciar el archivo
      for (const { item, file } of added) {
        void crearMiniatura(file).then((thumb) => {
          if (!thumb || !motor.envios.ofrece(item.id)) return // sin miniatura, o el archivo ya se quitó
          setFiles((prev) =>
            prev.map((x) => (x.id === item.id ? { ...x, thumb } : x)),
          )
          motor.post(anuncio({ ...item, thumb }))
        })
      }
    },
    [motor],
  )

  const removeFile = useCallback(
    (id: string) => {
      motor.envios.retirar(id)
      setFiles((prev) => prev.filter((f) => f.id !== id))
      motor.post({ t: 'file-remove', id })
    },
    [motor],
  )

  const addText = useCallback(
    (format: string, content: string) => {
      const id = randomId()
      setTexts((prev) => [...prev, { id, format, content, mine: true }])
      partirTexto(id, format, content).forEach(motor.post)
    },
    [motor],
  )

  const removeText = useCallback(
    (id: string) => {
      setTexts((prev) => prev.filter((t) => t.id !== id))
      motor.post({ t: 'text-remove', id })
    },
    [motor],
  )

  // Cancela una transferencia propia: una descarga (en cola o en marcha) o un envío
  const cancelDownload = useCallback(
    (id: string) => {
      if (!motor.descargas.cancelar(id) && motor.envios.parar(id))
        motor.post({ t: 'file-cancel', id })
    },
    [motor],
  )

  return {
    files,
    texts,
    connected,
    transfers,
    notice,
    myName,
    peerName,
    setMyName,
    addFiles,
    removeFile,
    addText,
    removeText,
    download: motor.peticiones.descargar,
    downloadAll: motor.peticiones.descargarTodo,
    cancelDownload,
  }
}
