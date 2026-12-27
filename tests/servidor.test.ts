import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest'
import { WebSocket } from 'ws'
import type { FromServer, ToServer } from '../shared/protocolo/protocol'

// Servidor real en un puerto libre, con una web mínima y un archivo secreto justo fuera de su carpeta
let port: number
let dir: string
const open: WebSocket[] = []

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'transferir-'))
  mkdirSync(join(dir, 'dist'))
  writeFileSync(join(dir, 'dist', 'index.html'), '<h1>web</h1>')
  writeFileSync(join(dir, 'secreto.txt'), 'secreto')
  port = await new Promise<number>((ok) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address() as AddressInfo
      probe.close(() => ok(port))
    })
  })
  process.env.PORT = String(port)
  process.env.DIST_DIR = join(dir, 'dist')
  await import('../server/index')
  await vi.waitFor(() => get('/health'))
})

afterEach(() => open.splice(0).forEach((ws) => ws.terminate()))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

// http.request y no fetch: fetch normalizaría los «..» antes de enviarlos
function get(path: string) {
  return new Promise<{ status: number; body: string; csp: string }>(
    (ok, fail) => {
      request({ port, path }, (res) => {
        let body = ''
        res.on('data', (d) => (body += d))
        res.on('end', () =>
          ok({
            status: res.statusCode!,
            body,
            csp: String(res.headers['content-security-policy']),
          }),
        )
      })
        .on('error', fail)
        .end()
    },
  )
}

// Dispositivo conectado al servidor; `next` da los mensajes en orden de llegada
async function device(origin = `http://localhost:${port}`) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`, { origin })
  open.push(ws)
  const inbox: FromServer[] = []
  ws.on('message', (d) => inbox.push(JSON.parse(String(d))))
  await new Promise((ok, fail) => ws.once('open', ok).once('error', fail))
  return {
    ws,
    inbox,
    send: (m: ToServer) => ws.send(JSON.stringify(m)),
    async next(): Promise<FromServer> {
      await expect.poll(() => inbox.length).toBeGreaterThan(0)
      return inbox.shift()!
    },
  }
}

async function creator(deviceId: string) {
  const a = await device()
  a.send({ t: 'create', deviceId })
  const m = await a.next()
  if (m.t !== 'created') throw new Error(`respuesta inesperada: ${m.t}`)
  return { a, token: m.token }
}

describe('web', () => {
  test('serves the app, with a policy that forbids inline scripts', async () => {
    const res = await get('/')
    expect(res).toMatchObject({ status: 200, body: '<h1>web</h1>' })
    expect(res.csp).toContain("script-src 'self';")
  })

  test.each([
    '/../secreto.txt',
    '/%2e%2e/secreto.txt',
    '/..%5csecreto.txt',
    '/assets/..%2f..%2fsecreto.txt',
    '/.env',
  ])('does not serve %s', async (path) => {
    const res = await get(path)
    expect(res.status).toBe(400)
    expect(res.body).not.toContain('secreto')
  })
})

describe('pairing', () => {
  test('nothing reaches the other device until the creator accepts', async () => {
    const { a, token } = await creator('device-a1')
    const b = await device()
    b.send({ t: 'join', token, deviceId: 'device-b1' })
    expect(await b.next()).toEqual({ t: 'pending' })
    expect(await a.next()).toEqual({ t: 'join-request' })

    b.send({ t: 'signal', data: 'antes de tiempo' })
    b.send({ t: 'accept' }) // tampoco puede aceptarse a sí mismo
    a.send({ t: 'accept' })
    expect(await b.next()).toEqual({ t: 'joined' })
    expect(await a.next()).toEqual({ t: 'peer-joined' })

    b.send({ t: 'signal', data: { sdp: 'x' } })
    expect(await a.next()).toEqual({ t: 'signal', data: { sdp: 'x' } })
  })

  test('a rejected device is told so', async () => {
    const { a, token } = await creator('device-a2')
    const b = await device()
    b.send({ t: 'join', token, deviceId: 'device-b2' })
    await a.next()
    a.send({ t: 'reject' })
    expect(await b.next()).toEqual({ t: 'pending' })
    expect(await b.next()).toEqual({ t: 'error', code: 'rejected' })
  })
})

describe('abuse', () => {
  test('refuses a WebSocket opened from another site', async () => {
    await expect(device('https://evil.example')).rejects.toThrow('403')
  })

  test('disconnects whoever keeps sending invalid messages', async () => {
    const { ws } = await device()
    const closed = new Promise<number>((ok) => ws.once('close', ok))
    for (let i = 0; i < 5; i++) ws.send('basura')
    expect(await closed).toBe(1008)
  })

  // El último del archivo: deja esta IP bloqueada un minuto
  test('stops answering guesses after 20 wrong codes', async () => {
    const b = await device()
    for (let i = 0; i < 20; i++) {
      b.send({ t: 'join', token: 'K7M2XQ9P', deviceId: 'device-b3' })
      expect(await b.next()).toEqual({ t: 'error', code: 'not_found' })
    }
    b.send({ t: 'join', token: 'K7M2XQ9P', deviceId: 'device-b3' })
    expect(await b.next()).toEqual({ t: 'error', code: 'rate_limited' })
  })
})
