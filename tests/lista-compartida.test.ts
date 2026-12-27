import { describe, expect, test } from 'vitest'
import {
  conArchivoRemoto,
  conTextoRemoto,
  crearTextosEntrantes,
  sinRemoto,
  type FileItem,
  type TextItem,
} from '../client/src/sala/lista-compartida'
import { TEXT_PART, partirTexto } from '../client/src/sala/mensajes'

const announced = (id: string, name = 'suyo.txt') =>
  ({ t: 'file-add', id, name, size: 1, mime: 'text/plain' }) as const
const file = (id: string, mine: boolean): FileItem => ({
  id,
  name: 'original.txt',
  size: 1,
  mime: 'text/plain',
  mine,
  available: true,
})
const text = (id: string, content: string, mine = false): TextItem => ({
  id,
  format: 'text',
  content,
  mine,
})
const part = (id: string, part: number, parts: number, content = 'x') =>
  ({ t: 'text-add', id, format: 'text', content, part, parts }) as const

describe('what the other device can change', () => {
  // Conoce mis ids porque se los anuncio: podría intentar suplantar lo mío
  test('never my own entries', () => {
    const files = [file('a', true)]
    expect(conArchivoRemoto(files, announced('a'))).toBe(files)
    expect(sinRemoto(files, 'a')).toEqual(files)
    const texts = [text('b', 'mío', true)]
    expect(conTextoRemoto(texts, text('b', 'suyo'))).toBe(texts)
  })

  test('announcing a file again updates it and makes it available', () => {
    const gone = { ...file('a', false), available: false }
    expect(conArchivoRemoto([gone], announced('a', 'nuevo.txt'))).toEqual([
      expect.objectContaining({ name: 'nuevo.txt', available: true }),
    ])
  })

  test('at most 1000 files, without counting mine', () => {
    let files = [file('mine', true)]
    for (let i = 0; i < 1001; i++)
      files = conArchivoRemoto(files, announced(`f${i}`))
    expect(files).toHaveLength(1001)
  })

  test('at most 100 texts and 20 million characters', () => {
    let texts: TextItem[] = []
    for (let i = 0; i < 101; i++)
      texts = conTextoRemoto(texts, text(`${i}`, ''))
    expect(texts).toHaveLength(100)

    const big = [text('a', 'x'.repeat(15_000_000))]
    expect(conTextoRemoto(big, text('b', 'x'.repeat(5_000_001)))).toBe(big)
    // Reemplazar un texto no cuenta el que se va
    expect(conTextoRemoto(big, text('a', 'x'.repeat(16_000_000)))).not.toBe(big)
  })
})

describe('texts in parts', () => {
  test.each([0, 1, TEXT_PART, TEXT_PART + 1, 3 * TEXT_PART])(
    'a text of %i characters is rebuilt, even out of order',
    (length) => {
      const content = Array.from({ length }, (_, i) => i % 10).join('')
      const incoming = crearTextosEntrantes()
      const parts = partirTexto('a', 'json', content).reverse()
      const results = parts.map((m) =>
        m.t === 'text-add' ? incoming.anadir(m) : null,
      )
      expect(results.slice(0, -1).every((r) => r === null)).toBe(true)
      expect(results.at(-1)).toMatchObject({ content, format: 'json' })
    },
  )

  test('at most 20 half-received texts at a time', () => {
    const incoming = crearTextosEntrantes()
    for (let i = 0; i < 20; i++) incoming.anadir(part(`${i}`, 0, 2))
    incoming.anadir(part('extra', 0, 2))
    expect(incoming.anadir(part('extra', 1, 2))).toBeNull()
    expect(incoming.anadir(part('0', 1, 2))).toMatchObject({ content: 'xx' })
  })
})
