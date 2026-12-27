import { describe, expect, test } from 'vitest'
import {
  formatToken,
  isValidToken,
  newToken,
  normalizeToken,
  randomId,
  sanitizeToken,
} from '../shared/token/token'

describe('token', () => {
  test('generated tokens are always valid', () => {
    for (let i = 0; i < 500; i++) expect(isValidToken(newToken())).toBe(true)
  })

  test('accepts what a person would type: lowercase, spaces and hyphens', () => {
    expect(normalizeToken(' k7m2-xq9p ')).toBe('K7M2XQ9P')
    expect(sanitizeToken('k7m2 xq9p')).toBe('K7M2XQ9P')
  })

  test('drops ambiguous characters and anything past 8', () => {
    expect(sanitizeToken('0O1IL-K7M2XQ9PZZZ')).toBe('K7M2XQ9P')
  })

  test.each(['', 'K7M2XQ9', 'K7M2XQ9PP', 'K7M2XQ90', 'k7m2xq9p'])(
    'rejects %j as a token',
    (t) => expect(isValidToken(t)).toBe(false),
  )

  test('formats the token in two groups', () => {
    expect(formatToken('K7M2XQ9P')).toBe('K7M2-XQ9P')
  })

  // parseMsg solo admite ids con esta forma: si cambia uno y no el otro, no se transfiere nada
  test('random ids are 32 hex characters', () => {
    expect(randomId()).toMatch(/^[0-9a-f]{32}$/)
  })
})
