import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, writeFileSync } from 'node:fs'
import type { Page, TestInfo } from '@playwright/test'
import { args, emparejar, expect, pedirUnirse, test } from './dispositivos'

const MB = 1024 * 1024

function crearArchivo(info: TestInfo, nombre: string, bytes: number) {
  const ruta = info.outputPath(nombre)
  writeFileSync(ruta, randomBytes(bytes))
  return ruta
}

async function hash(ruta: string) {
  const h = createHash('sha256')
  for await (const trozo of createReadStream(ruta)) h.update(trozo as Buffer)
  return h.digest('hex')
}

const anadir = (page: Page, rutas: string | string[]) =>
  page.locator('input[type=file]').setInputFiles(rutas)

const barra = (page: Page) => page.getByRole('progressbar')

test('files arrive byte by byte in both directions', async ({
  pc,
  movil,
}, info) => {
  await emparejar(pc, movil)
  // 20 MB superan la ventana de 8 MB: el envío tiene que parar y seguir con las confirmaciones
  const grande = crearArchivo(info, 'grande.bin', 20 * MB)
  const vacio = crearArchivo(info, 'vacío.txt', 0)

  for (const [origen, destino, ruta, nombre] of [
    [pc, movil, grande, 'grande.bin'],
    [movil, pc, vacio, 'vacío.txt'],
  ] as const) {
    await anadir(origen, ruta)
    const descarga = destino.waitForEvent('download')
    await destino.getByRole('button', { name: `Descargar ${nombre}` }).click()
    const archivo = await descarga
    expect(archivo.suggestedFilename()).toBe(nombre)
    expect(await hash(await archivo.path())).toBe(await hash(ruta))
  }
})

test('downloads several files one after another', async ({
  pc,
  movil,
}, info) => {
  await emparejar(pc, movil)
  const rutas = ['a.bin', 'b.bin', 'c.bin'].map((n) =>
    crearArchivo(info, n, 2 * MB),
  )
  await anadir(pc, rutas)
  const recibidos: string[] = []
  movil.on('download', (d) => recibidos.push(d.suggestedFilename()))
  await movil.getByRole('button', { name: 'Descargar todos (3)' }).click()
  await expect.poll(() => recibidos).toEqual(['a.bin', 'b.bin', 'c.bin'])
})

test('files can be dropped and pasted, but not over the Text tab', async ({
  pc,
  movil,
}) => {
  await emparejar(pc, movil)
  const lanzar = (evento: 'drop' | 'paste', nombre: string, tipo: string) =>
    pc.evaluate(
      ([evento, nombre, tipo]) => {
        const datos = new DataTransfer()
        datos.items.add(new File(['x'], nombre, { type: tipo }))
        const opciones = { bubbles: true, cancelable: true }
        document.body.dispatchEvent(
          evento === 'drop'
            ? new DragEvent('drop', { ...opciones, dataTransfer: datos })
            : new ClipboardEvent('paste', {
                ...opciones,
                clipboardData: datos,
              }),
        )
      },
      [evento, nombre, tipo],
    )

  await lanzar('drop', 'soltado.txt', 'text/plain')
  await expect(movil.getByText('soltado.txt')).toBeVisible()
  await lanzar('paste', 'image.png', 'image/png') // así llegan las capturas de pantalla
  await expect(movil.getByText(/^captura-\d{4}-.*\.png$/)).toBeVisible()

  await pc.getByRole('tab', { name: 'Texto' }).click()
  await lanzar('paste', 'oculto.txt', 'text/plain')
  await pc.getByRole('tab', { name: 'Archivos' }).click()
  await expect(pc.getByRole('listitem')).toHaveCount(2)
})

test('a cut transfer continues where it stopped', async ({
  pc,
  movil,
}, info) => {
  await emparejar(pc, movil)
  const ruta = crearArchivo(info, 'video.bin', 60 * MB)
  await anadir(pc, ruta)
  const descarga = movil.waitForEvent('download')
  await movil.getByRole('button', { name: 'Descargar video.bin' }).click()

  // Corta el canal en cuanto hay algo escrito, dentro de la página para no llegar tarde
  await movil.waitForFunction(() => {
    const avance = document
      .querySelector('[role=progressbar]')
      ?.getAttribute('aria-valuenow')
    if (Number(avance ?? 0) < 5) return false
    window.canales.at(-1)!.close()
    return true
  })
  // Cerrar el canal espera a que el otro lado vacíe hasta 4 MB pendientes: con el equipo cargado tarda
  await expect(movil.getByText(/Transferencia interrumpida/)).toBeVisible({
    timeout: 30_000,
  })

  const archivo = await descarga
  expect(await hash(await archivo.path())).toBe(await hash(ruta))
})

// El otro se apaga o pierde la wifi: nadie cierra la conexión de forma ordenada
test('notices when the other device vanishes', async ({
  pc,
  playwright,
  baseURL,
}) => {
  const servidor = await playwright.chromium.launchServer({ args })
  const navegador = await playwright.chromium.connect(servidor.wsEndpoint())
  const otro = await (await navegador.newContext({ baseURL })).newPage()
  await emparejar(pc, otro)

  await servidor.kill()
  // Chrome tarda unos 6 s en ver la conexión caída y la app espera otros 5 por si vuelve
  await expect(pc.getByText('Reconectando…')).toBeVisible({ timeout: 25_000 })
})

test('cancelling stops both sides and the file can be asked for again', async ({
  pc,
  movil,
}, info) => {
  await emparejar(pc, movil)
  await anadir(pc, crearArchivo(info, 'video.bin', 60 * MB))
  await movil.getByRole('button', { name: 'Descargar video.bin' }).click()
  await movil.getByRole('button', { name: 'Cancelar video.bin' }).click()

  await expect(barra(movil)).toHaveCount(0)
  await expect(barra(pc)).toHaveCount(0)
  await expect(pc.getByText(/se canceló en el otro/)).toBeVisible()
  await expect(
    movil.getByRole('button', { name: 'Descargar video.bin' }),
  ).toBeVisible()
})

test('texts are shared, edited and removed', async ({ pc, movil }) => {
  await emparejar(pc, movil)
  for (const page of [pc, movil])
    await page.getByRole('tab', { name: 'Texto' }).click()

  const area = pc.getByLabel('Texto para compartir')
  await area.fill('hola <b>móvil</b>')
  await pc.getByRole('button', { name: 'Añadir' }).click()
  // El HTML se enseña como texto: lo que llega del otro lado nunca se interpreta
  await expect(movil.getByText('hola <b>móvil</b>')).toBeVisible()
  await expect(
    movil.getByRole('button', { name: /^Editar fragmento/ }),
  ).toHaveCount(0)

  await pc.getByRole('button', { name: /^Editar fragmento/ }).click()
  await area.fill('corregido')
  await pc.getByRole('button', { name: 'Guardar' }).click()
  await expect(movil.getByText('corregido')).toBeVisible()
  await expect(movil.getByText('hola <b>móvil</b>')).toHaveCount(0)

  await pc.getByRole('button', { name: /^Quitar fragmento/ }).click()
  await expect(movil.getByText('Aún no hay textos.')).toBeVisible()
})

test('a device that gives up or is rejected does not enter', async ({
  pc,
  movil,
}) => {
  await pedirUnirse(pc, movil)
  await movil.getByRole('button', { name: 'Cancelar' }).click()
  await expect(pc.getByText('Un dispositivo quiere unirse')).toHaveCount(0)

  await movil.getByRole('button', { name: 'Unirme' }).click()
  await pc.getByRole('button', { name: 'Rechazar' }).click()
  await expect(
    movil.getByText('El otro dispositivo rechazó la conexión'),
  ).toBeVisible()
  await expect(pc.getByText('Un dispositivo quiere unirse')).toHaveCount(0)
})

test('reloading returns to the room; leaving closes it for both', async ({
  pc,
  movil,
}, info) => {
  await emparejar(pc, movil)
  await anadir(pc, crearArchivo(info, 'foto.bin', 10))
  await expect(movil.getByText('foto.bin')).toBeVisible()
  const desborda = await movil.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  expect(desborda).toBe(false)

  await movil.reload() // vuelve sola, sin que el PC tenga que aceptar otra vez
  await expect(movil.getByText('foto.bin')).toBeVisible()

  await movil.getByRole('button', { name: 'Salir' }).click()
  await expect(pc.getByText('El otro dispositivo cerró la sala')).toBeVisible()
  await expect(pc.getByRole('button', { name: 'Crear sala' })).toBeVisible()
})
