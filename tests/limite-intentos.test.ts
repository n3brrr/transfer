import { beforeEach, describe, expect, test, vi } from 'vitest'

const MIN = 60_000
const T0 = 1_000_000
type Limiter = typeof import('../server/sala/limite-intentos')
let limiter: Limiter

// El módulo guarda los contadores: cada test empieza con una copia nueva
beforeEach(async () => {
  vi.resetModules()
  limiter = await import('../server/sala/limite-intentos')
})

function fail(ip: string, times: number, now = T0) {
  for (let i = 0; i < times; i++) limiter.registerFailure(ip, now)
}

describe('failed attempts', () => {
  test('blocks an IP at its 20th failure in a minute', () => {
    fail('1.1.1.1', 19)
    expect(limiter.allowAttempt('1.1.1.1', T0)).toBe(true)
    fail('1.1.1.1', 1)
    expect(limiter.allowAttempt('1.1.1.1', T0)).toBe(false)
  })

  test('does not block the other IPs', () => {
    fail('1.1.1.1', 20)
    expect(limiter.allowAttempt('2.2.2.2', T0)).toBe(true)
  })

  test('lets the IP try again after a minute', () => {
    fail('1.1.1.1', 20)
    expect(limiter.allowAttempt('1.1.1.1', T0 + MIN - 1)).toBe(false)
    expect(limiter.allowAttempt('1.1.1.1', T0 + MIN)).toBe(true)
  })

  test('blocks everyone at 200 failures spread over many IPs', () => {
    for (let i = 0; i < 20; i++) fail(`10.0.0.${i}`, 10)
    expect(limiter.allowAttempt('2.2.2.2', T0)).toBe(false)
  })
})

describe('created rooms', () => {
  test('allows 10 per minute and IP', () => {
    for (let i = 0; i < 10; i++)
      expect(limiter.allowCreate('1.1.1.1', T0)).toBe(true)
    expect(limiter.allowCreate('1.1.1.1', T0)).toBe(false)
    expect(limiter.allowCreate('2.2.2.2', T0)).toBe(true)
    expect(limiter.allowCreate('1.1.1.1', T0 + MIN)).toBe(true)
  })
})

describe('housekeeping', () => {
  test('sweeping keeps the failures that still count', () => {
    fail('1.1.1.1', 20)
    limiter.sweepFailures(T0 + MIN - 1)
    expect(limiter.allowAttempt('1.1.1.1', T0 + MIN - 1)).toBe(false)
  })

  test('counts the rejected requests and resets on read', () => {
    fail('1.1.1.1', 20)
    limiter.allowAttempt('1.1.1.1', T0)
    limiter.allowAttempt('1.1.1.1', T0)
    expect(limiter.takeBlocked()).toBe(2)
    expect(limiter.takeBlocked()).toBe(0)
  })
})
