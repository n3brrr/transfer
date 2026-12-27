import { describe, expect, test, vi } from 'vitest'
import {
  newSend,
  sendFile,
  stopSend,
} from '../client/src/transferencia/transferencia'

const MB = 1024 * 1024
const WINDOW = 8 * MB
const id = 'a'.repeat(32)

// Canal falso: apunta lo que se envía y deja mover el búfer de salida a mano
class FakeChannel extends EventTarget {
  bufferedAmount = 0
  bufferedAmountLowThreshold = 0
  control: { t: string }[] = []
  sent = 0
  send(data: string | Uint8Array) {
    if (typeof data === 'string') this.control.push(JSON.parse(data))
    else this.sent += data.byteLength
  }
}

function start(size: number, offset = 0) {
  const ch = new FakeChannel()
  const s = newSend()
  s.acked = offset
  const done = sendFile(
    ch as unknown as RTCDataChannel,
    id,
    new Blob([new Uint8Array(size)]),
    s,
    offset,
  )
  done.catch(() => {}) // cada test comprueba el resultado; aquí solo se evita el aviso
  const ack = (received: number) => {
    s.acked = received
    s.wake?.()
  }
  // El envío está parado cuando espera hueco
  const blocked = () => vi.waitFor(() => expect(s.wake).not.toBeNull())
  return { ch, s, done, ack, blocked }
}

describe('sending in chunks', () => {
  test('announces, sends every byte and closes', async () => {
    const { ch, done } = start(MB + 5)
    expect(await done).toBe(true)
    expect(ch.sent).toBe(MB + 5)
    expect(ch.control).toEqual([
      { t: 'file-start', id },
      { t: 'file-end', id },
    ])
  })

  test('an empty file is still announced and closed', async () => {
    const { ch, done } = start(0)
    expect(await done).toBe(true)
    expect(ch.control.map((m) => m.t)).toEqual(['file-start', 'file-end'])
  })

  test('resumes from the offset', async () => {
    const { ch, done } = start(3 * MB, 2 * MB)
    await done
    expect(ch.sent).toBe(MB)
  })

  test('stops at 8 MB without confirmation and goes on after an ack', async () => {
    const { ch, done, ack, blocked } = start(10 * MB)
    await blocked()
    expect(ch.sent).toBe(WINDOW)
    ack(MB)
    await blocked()
    expect(ch.sent).toBe(WINDOW + MB)
    ack(5 * MB)
    expect(await done).toBe(true)
    expect(ch.sent).toBe(10 * MB)
  })

  test('waits while the channel buffer is full', async () => {
    const ch = new FakeChannel()
    ch.bufferedAmount = 5 * MB
    const s = newSend()
    const done = sendFile(
      ch as unknown as RTCDataChannel,
      id,
      new Blob([new Uint8Array(10)]),
      s,
    )
    await vi.waitFor(() => expect(s.wake).not.toBeNull())
    expect(ch.sent).toBe(0)
    ch.bufferedAmount = 0
    ch.dispatchEvent(new Event('bufferedamountlow'))
    expect(await done).toBe(true)
    expect(ch.sent).toBe(10)
  })

  test('cancelling wakes a blocked send and never says file-end', async () => {
    const { ch, s, done, blocked } = start(10 * MB)
    await blocked()
    stopSend(s)
    expect(await done).toBe(false)
    expect(ch.control.map((m) => m.t)).toEqual(['file-start'])
  })

  test('fails when the channel closes halfway', async () => {
    const { ch, done, blocked } = start(10 * MB)
    await blocked()
    ch.dispatchEvent(new Event('close'))
    await expect(done).rejects.toThrow('Conexión perdida')
  })
})
