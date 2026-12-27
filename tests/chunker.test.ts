import { describe, expect, test, vi } from 'vitest'
import {
  CHUNK_SIZE,
  chunks,
  receiver,
} from '../client/src/transferencia/trocear-y-recomponer'

const MB = 1024 * 1024

// Bytes que no se repiten cada 256: un bloque perdido o cambiado de sitio se nota
function bytes(size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size)
  for (let i = 0; i < size; i++) out[i] = (i * 31 + (i >> 8) * 17) & 0xff
  return out
}

async function split(data: Uint8Array<ArrayBuffer>, start = 0) {
  const out: ArrayBuffer[] = []
  for await (const c of chunks(new Blob([data]), undefined, start))
    out.push(c.slice().buffer) // el canal entrega cada bloque en su propio búfer
  return out
}

function sink() {
  const parts: Blob[] = []
  return {
    write: async (b: Blob) => void parts.push(b),
    bytes: async () => new Uint8Array(await new Blob(parts).arrayBuffer()),
  }
}

describe('splitting and joining', () => {
  // Tamaños alrededor de los límites: bloque (64 KB) y lectura de disco (2 MB)
  test.each([
    0,
    1,
    CHUNK_SIZE - 1,
    CHUNK_SIZE,
    CHUNK_SIZE + 1,
    2 * MB,
    2 * MB + 1,
    5 * MB + 123,
  ])('%i bytes arrive intact', async (size) => {
    const data = bytes(size)
    const parts = await split(data)
    expect(parts).toHaveLength(Math.ceil(size / CHUNK_SIZE))
    expect(parts.every((p) => p.byteLength <= CHUNK_SIZE)).toBe(true)

    const out = sink()
    const rec = receiver(size, out.write)
    parts.forEach((p) => rec.push(p))
    await rec.finish()
    expect(Buffer.compare(await out.bytes(), data)).toBe(0)
  })

  test('resuming continues exactly where it stopped', async () => {
    const data = bytes(3 * MB)
    const cut = 20 * CHUNK_SIZE
    const out = sink()
    const rec = receiver(data.length, out.write)
    for (const p of (await split(data)).slice(0, 20)) rec.push(p)

    expect(await rec.flush()).toBe(cut)
    for (const p of await split(data, cut)) rec.push(p)
    await rec.finish()
    expect(Buffer.compare(await out.bytes(), data)).toBe(0)
  })
})

describe('receiving', () => {
  test('fails when bytes are missing', async () => {
    const rec = receiver(10, sink().write)
    rec.push(new ArrayBuffer(9))
    await expect(rec.finish()).rejects.toThrow('9 de 10')
  })

  test('fails as soon as there are too many bytes', () => {
    const rec = receiver(10, sink().write)
    expect(() => rec.push(new ArrayBuffer(11))).toThrow('más datos')
  })

  test('refuses to pile up more than 32 MB in memory', () => {
    // La primera escritura no termina nunca: disco parado
    const rec = receiver(100 * MB, () => new Promise(() => {}))
    rec.push(new ArrayBuffer(MB)) // esta ya se está escribiendo
    for (let i = 0; i < 32; i++) rec.push(new ArrayBuffer(MB))
    expect(() => rec.push(new ArrayBuffer(1))).toThrow('más rápido')
  })

  test('confirms only what has been written', async () => {
    let release = () => {}
    const onWritten = vi.fn()
    const write = () => new Promise<void>((ok) => (release = ok))
    const rec = receiver(MB, write, onWritten)
    rec.push(new ArrayBuffer(MB))
    expect(onWritten).not.toHaveBeenCalled()
    release()
    await rec.finish()
    expect(onWritten).toHaveBeenCalledExactlyOnceWith(MB)
  })

  test('reports a write failure once and never finishes well', async () => {
    const onError = vi.fn()
    const disk = new Error('disco lleno')
    const rec = receiver(
      2 * MB,
      () => Promise.reject(disk),
      () => {},
      onError,
    )
    rec.push(new ArrayBuffer(MB))
    rec.push(new ArrayBuffer(MB))
    await expect(rec.finish()).rejects.toBe(disk)
    expect(await rec.flush()).toBe(-1)
    expect(onError).toHaveBeenCalledExactlyOnceWith(disk)
  })

  test('writes nothing else after aborting', async () => {
    const write = vi.fn(async () => {})
    const rec = receiver(10, write)
    rec.push(new ArrayBuffer(10))
    rec.abort()
    await expect(rec.finish()).rejects.toThrow('cancelada')
    expect(write).not.toHaveBeenCalled()
  })
})
