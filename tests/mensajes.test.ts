import { describe, expect, test } from 'vitest'
import { TEXT_PART, parseMsg } from '../client/src/sala/mensajes'

const id = 'a'.repeat(32)
const parse = (m: unknown) => parseMsg(JSON.stringify(m))

describe('messages from the other device', () => {
  test.each([
    { t: 'ping' },
    { t: 'bye' },
    { t: 'file-remove', id },
    { t: 'file-request', id },
    { t: 'file-request', id, offset: 10 },
    { t: 'file-ack', id, received: 0 },
    { t: 'text-add', id, format: 'json', content: '{}', part: 0, parts: 1 },
  ])('accepts %j', (m) => expect(parse(m)).toEqual(m))

  test('cleans the name, type and thumbnail of an announced file', () => {
    expect(
      parse({
        t: 'file-add',
        id,
        name: '../a.html',
        size: 5,
        mime: 'text/html',
        thumb: 'https://example.com/x.jpg',
      }),
    ).toEqual({
      t: 'file-add',
      id,
      name: '.._a.html',
      size: 5,
      mime: 'application/octet-stream',
      thumb: undefined,
    })
  })

  test('drops the fields that are not part of the protocol', () => {
    expect(parse({ t: 'file-end', id, extra: 1 })).toEqual({
      t: 'file-end',
      id,
    })
  })

  test.each([
    null,
    [],
    'ping',
    { t: 'unknown' },
    { t: 'hello', name: 5 },
    { t: 'file-remove', id: '__proto__' },
    { t: 'file-remove', id: id.toUpperCase() },
    { t: 'file-add', id, name: 'a', size: -1 },
    { t: 'file-add', id, name: 'a', size: 1.5 },
    { t: 'file-add', id, name: 'a', size: 2 ** 40 + 1 },
    { t: 'file-request', id, offset: -1 },
    { t: 'file-ack', id, received: '5' },
    { t: 'text-add', id, content: 'a', part: 1, parts: 1 },
    { t: 'text-add', id, content: 'a', part: 0, parts: 0 },
    { t: 'text-add', id, content: 'a', part: 0, parts: 81 },
    {
      t: 'text-add',
      id,
      content: 'a'.repeat(TEXT_PART + 1),
      part: 0,
      parts: 1,
    },
  ])('rejects case %#', (m) => expect(parse(m)).toBeNull())

  test('rejects broken JSON and oversized messages', () => {
    expect(parseMsg('{')).toBeNull()
    const huge = JSON.stringify({ t: 'ping', x: 'a'.repeat(100_000) })
    expect(parseMsg(huge)).toBeNull()
  })

  // Cada carácter de control ocupa 6 al escaparlo en JSON: el peor caso legítimo debe caber
  test('accepts a full text part even when every character is escaped', () => {
    const content = '\u0001'.repeat(TEXT_PART)
    const m = { t: 'text-add', id, format: 'text', content, part: 0, parts: 80 }
    expect(parse(m)).toEqual(m)
  })
})
