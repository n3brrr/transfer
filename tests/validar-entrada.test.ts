import { describe, expect, test } from 'vitest'
import {
  isDangerousName,
  sanitizeDeviceName,
  sanitizeFormat,
  sanitizeMime,
  sanitizeName,
  sanitizeThumb,
} from '../client/src/transferencia/validar-entrada'

describe('file names', () => {
  test.each([
    ['informe final (2).pdf', 'informe final (2).pdf'],
    ['año_日本.txt', 'año_日本.txt'],
    ['../../etc/passwd', '.._.._etc_passwd'],
    ['C:\\Windows\\x.dll', 'C__Windows_x.dll'],
    ['a<b>c|d?.txt', 'a_b_c_d_.txt'],
    ['foto\u202Egpj.exe', 'fotogpj.exe'], // el RTL override la haría parecer .jpg
    ['a\u0000b\nc.txt', 'abc.txt'],
    ['informe.pdf. . ', 'informe.pdf'],
    ['CON', '_CON'],
    ['nul.txt', '_nul.txt'],
    ['console.txt', 'console.txt'],
    ['..', 'archivo'],
    ['', 'archivo'],
  ])('%j becomes %j', (raw, clean) => expect(sanitizeName(raw)).toBe(clean))

  test.each([null, undefined, 7, {}, ['a']])(
    'uses the default name for %j',
    (raw) => expect(sanitizeName(raw)).toBe('archivo'),
  )

  test('shortens long names keeping the extension', () => {
    const name = sanitizeName('a'.repeat(500) + '.pdf')
    expect(name).toHaveLength(200)
    expect(name.endsWith('.pdf')).toBe(true)
  })

  test('does not cut an emoji in half when shortening', () => {
    const name = sanitizeName('a'.repeat(195) + '😀'.repeat(10) + '.pdf')
    expect(name).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
  })
})

describe('device names', () => {
  test('collapses spaces, drops invisible characters and limits to 30', () => {
    expect(sanitizeDeviceName('  Móvil \u200B  de   Ana ')).toBe('Móvil de Ana')
    expect(sanitizeDeviceName('x'.repeat(99))).toHaveLength(30)
    expect(sanitizeDeviceName(null)).toBe('')
  })
})

describe('mime types', () => {
  test('keeps a normal type, in lowercase', () => {
    expect(sanitizeMime(' Image/PNG ')).toBe('image/png')
  })

  // Un navegador ejecutaría estos tipos si llegara a abrirlos como página
  test.each(['text/html', 'IMAGE/SVG+XML', 'application/javascript'])(
    'neutralizes %s',
    (mime) => expect(sanitizeMime(mime)).toBe('application/octet-stream'),
  )

  test.each(['', 'png', 'text/plain; x=1', 'a/' + 'b'.repeat(200), null])(
    'neutralizes the malformed %j',
    (mime) => expect(sanitizeMime(mime)).toBe('application/octet-stream'),
  )
})

describe('thumbnails', () => {
  const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(32)

  test('accepts a small JPEG data URL', () => {
    expect(sanitizeThumb(jpeg)).toBe(jpeg)
  })

  test.each([
    'https://example.com/pixel.jpg', // cargarla delataría la IP
    'data:image/svg+xml;base64,' + 'A'.repeat(32),
    jpeg + '" onerror="alert(1)',
    'data:image/jpeg;base64,' + 'A'.repeat(12_000),
    null,
  ])('rejects case %#', (raw) => expect(sanitizeThumb(raw)).toBeUndefined())
})

test('warns about files that run code when opened', () => {
  expect(isDangerousName('foto.jpg.EXE')).toBe(true)
  expect(isDangerousName('informe.pdf')).toBe(false)
  expect(isDangerousName('exe')).toBe(false)
})

test('an unknown text format falls back to plain text', () => {
  expect(sanitizeFormat('json')).toBe('json')
  expect(sanitizeFormat('__proto__')).toBe('text')
})
