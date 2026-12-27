import { beforeEach, describe, expect, test } from 'vitest'
import { Rooms } from '../server/sala/salas'

const MIN = 60_000
let now: number
let rooms: Rooms

beforeEach(() => {
  now = 1_000_000
  rooms = new Rooms(() => now)
})

// Sala con A (creador) y B ya emparejados
function paired(): string {
  const token = rooms.create('A')
  rooms.join(token, 'B')
  rooms.accept('A')
  return token
}

describe('joining', () => {
  test('a new device waits until the creator accepts it', () => {
    const token = rooms.create('A')
    expect(rooms.join(token, 'B')).toBe('pending')
    expect(rooms.peerOf('A')).toBeUndefined()

    expect(rooms.accept('A')).toBe('B')
    expect(rooms.peerOf('A')).toBe('B')
    expect(rooms.peerOf('B')).toBe('A')
  })

  test('accepts the token in lowercase, with spaces or hyphens', () => {
    const token = rooms.create('A')
    const typed = `${token.slice(0, 4)}- ${token.slice(4)}`.toLowerCase()
    expect(rooms.join(typed, 'B')).toBe('pending')
  })

  test('an unknown token is not found', () => {
    expect(rooms.join('K7M2XQ9P', 'B')).toBe('not_found')
  })

  test('the creator cannot join its own unpaired room', () => {
    expect(rooms.join(rooms.create('A'), 'A')).toBe('not_found')
  })

  test('a third device finds the room full', () => {
    expect(rooms.join(paired(), 'C')).toBe('full')
  })

  test('only one device can be waiting at a time', () => {
    const token = rooms.create('A')
    rooms.join(token, 'B')
    expect(rooms.join(token, 'C')).toBe('full')
    expect(rooms.pendingOf('A')).toBe('B')
  })
})

describe('answering a request', () => {
  test('rejecting frees the slot for another device', () => {
    const token = rooms.create('A')
    rooms.join(token, 'B')
    expect(rooms.reject('A')).toBe('B')
    expect(rooms.accept('A')).toBeNull()
    expect(rooms.join(token, 'C')).toBe('pending')
  })

  test('the waiting device cannot accept itself', () => {
    rooms.join(rooms.create('A'), 'B')
    expect(rooms.accept('B')).toBeNull()
    expect(rooms.peerOf('B')).toBeUndefined()
  })

  test('cancelling tells which creator to notify', () => {
    rooms.join(rooms.create('A'), 'B')
    expect(rooms.cancelPending('B')).toBe('A')
    expect(rooms.accept('A')).toBeNull()
  })

  test('a request expires only after 60 seconds', () => {
    rooms.join(rooms.create('A'), 'B')
    now += MIN
    expect(rooms.expirePending()).toEqual([])
    now += 1
    expect(rooms.expirePending()).toEqual([{ creator: 'A', joiner: 'B' }])
    expect(rooms.accept('A')).toBeNull()
  })
})

describe('expiry', () => {
  test('an unused token expires after 5 minutes', () => {
    const token = rooms.create('A')
    now += 5 * MIN
    expect(rooms.join(token, 'B')).toBe('pending')
    rooms.reject('A')
    now += 1
    expect(rooms.join(token, 'B')).toBe('expired')
  })

  test('a paired room outlives the token expiry', () => {
    const token = paired()
    now += 60 * MIN
    expect(rooms.join(token, 'B')).toBe('ok')
  })

  test('a device can come back within 2 minutes, without being accepted again', () => {
    const token = paired()
    rooms.leave('B')
    now += 2 * MIN
    expect(rooms.join(token, 'B')).toBe('ok')
    now += 10 * MIN // al volver se olvida la ausencia
    expect(rooms.join(token, 'A')).toBe('ok')
  })

  test('the room is gone once the 2 minutes have passed', () => {
    const token = paired()
    rooms.leave('B')
    now += 2 * MIN + 1
    expect(rooms.join(token, 'B')).toBe('not_found')
    expect(rooms.size).toBe(0)
  })
})

describe('leaving', () => {
  test('an unpaired room closes with its creator', () => {
    const token = rooms.create('A')
    rooms.leave('A')
    expect(rooms.join(token, 'B')).toBe('not_found')
  })

  test('creating again closes the previous room', () => {
    const token = paired()
    rooms.create('A')
    expect(rooms.join(token, 'C')).toBe('not_found')
    expect(rooms.peerOf('B')).toBeUndefined()
    expect(rooms.size).toBe(1)
  })
})
