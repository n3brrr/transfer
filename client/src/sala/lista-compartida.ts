import type { PeerMsg } from '../../../shared/protocolo/protocol'

// Qué hay en la sala y qué puede cambiar en ella el otro dispositivo (entrada no fiable).

export type FileItem = {
  id: string
  name: string
  size: number
  mime: string
  mine: boolean
  available: boolean
  thumb?: string
}
export type TextItem = {
  id: string
  format: string
  content: string
  mine: boolean
}

type FileAdd = Extract<PeerMsg, { t: 'file-add' }>
type TextAdd = Extract<PeerMsg, { t: 'text-add' }>

// Topes a lo que puede mandar el otro dispositivo; los de cada mensaje, en mensajes.ts
const MAX_REMOTE_FILES = 1000
const MAX_REMOTE_TEXTS = 100
const MAX_REMOTE_TEXT_CHARS = 20_000_000 // entre todos los textos recibidos
const MAX_INCOMING_TEXTS = 20 // textos a medio recibir a la vez

export const anuncio = (f: FileItem): FileAdd => ({
  t: 'file-add',
  id: f.id,
  name: f.name,
  size: f.size,
  mime: f.mime,
  thumb: f.thumb,
})

// El otro dispositivo solo puede tocar lo suyo: nunca una entrada mía (conoce mis ids)
export function conArchivoRemoto(prev: FileItem[], m: FileAdd): FileItem[] {
  const item: FileItem = {
    id: m.id,
    name: m.name,
    size: m.size,
    mime: m.mime,
    mine: false,
    available: true,
    thumb: m.thumb,
  }
  const old = prev.find((f) => f.id === m.id)
  if (old?.mine) return prev
  if (old) return prev.map((f) => (f.id === m.id ? item : f))
  return prev.filter((f) => !f.mine).length >= MAX_REMOTE_FILES
    ? prev
    : [...prev, item]
}

export function conTextoRemoto(prev: TextItem[], item: TextItem): TextItem[] {
  if (prev.some((t) => t.id === item.id && t.mine)) return prev
  const rest = prev.filter((t) => !t.mine && t.id !== item.id)
  const chars = rest.reduce((n, t) => n + t.content.length, 0)
  const known = prev.some((t) => t.id === item.id)
  if (!known && rest.length >= MAX_REMOTE_TEXTS) return prev
  if (chars + item.content.length > MAX_REMOTE_TEXT_CHARS) return prev
  return known
    ? prev.map((t) => (t.id === item.id ? item : t))
    : [...prev, item]
}

// Lo que quita el otro dispositivo: solo si es suyo
export const sinRemoto = <T extends { id: string; mine: boolean }>(
  prev: T[],
  id: string,
): T[] => prev.filter((x) => x.id !== id || x.mine)

// Junta las partes de los textos que están llegando. `anadir` devuelve el texto cuando ya está completo.
export function crearTextosEntrantes() {
  const buffers = new Map<
    string,
    { parts: number; chunks: (string | undefined)[] }
  >()
  return {
    anadir(m: TextAdd): TextItem | null {
      let buffer = buffers.get(m.id)
      if (!buffer || buffer.parts !== m.parts) {
        if (!buffer && buffers.size >= MAX_INCOMING_TEXTS) return null
        buffer = {
          parts: m.parts,
          chunks: new Array<string | undefined>(m.parts).fill(undefined),
        }
        buffers.set(m.id, buffer)
      }
      buffer.chunks[m.part] = m.content
      if (buffer.chunks.some((p) => p === undefined)) return null
      buffers.delete(m.id)
      return {
        id: m.id,
        format: m.format,
        content: buffer.chunks.join(''),
        mine: false,
      }
    },
    olvidar: (id: string) => void buffers.delete(id),
    vaciar: () => buffers.clear(),
  }
}
