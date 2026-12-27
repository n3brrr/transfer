import {
  test as base,
  devices,
  expect,
  type Browser,
  type Page,
} from '@playwright/test'

declare global {
  interface Window {
    canales: RTCDataChannel[]
  }
}

// Dos dispositivos: cada uno en su propio proceso de navegador, conectados por WebRTC de verdad
type Dispositivos = { pc: Page; movil: Page }
type Navegadores = { navegadorPc: Browser; navegadorMovil: Browser }

// Sin esto Chrome oculta la IP local con un nombre mDNS, que no se resuelve en los equipos de CI
export const args = ['--disable-features=WebRtcHideLocalIpsWithMdns']

async function preparar(page: Page, errores: string[]) {
  page.on('pageerror', (e) => errores.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errores.push(m.text())
  })
  await page.addInitScript(() => {
    // Los diálogos de guardar del sistema no se pueden automatizar: se usa la descarga normal del navegador
    Reflect.deleteProperty(window, 'showSaveFilePicker')
    Reflect.deleteProperty(window, 'showDirectoryPicker')
    // Guarda los canales para poder cortarlos desde un test
    window.canales = []
    const crear = RTCPeerConnection.prototype.createDataChannel
    RTCPeerConnection.prototype.createDataChannel = function (...a) {
      const canal = crear.apply(this, a)
      window.canales.push(canal)
      return canal
    }
  })
}

export const test = base.extend<
  Dispositivos & { errores: string[] },
  Navegadores
>({
  navegadorPc: [
    async ({ playwright }, use) => {
      const b = await playwright.chromium.launch({ args })
      await use(b)
      await b.close()
    },
    { scope: 'worker' },
  ],
  navegadorMovil: [
    async ({ playwright }, use) => {
      const b = await playwright.chromium.launch({ args })
      await use(b)
      await b.close()
    },
    { scope: 'worker' },
  ],
  // Ningún test pasa si la página da errores (incluidos los bloqueos de la CSP)
  // eslint-disable-next-line no-empty-pattern -- Playwright exige desestructurar aquí
  errores: async ({}, use) => {
    const errores: string[] = []
    await use(errores)
    expect(errores).toEqual([])
  },
  pc: async ({ navegadorPc, baseURL, errores }, use) => {
    const context = await navegadorPc.newContext({ baseURL })
    const page = await context.newPage()
    await preparar(page, errores)
    await use(page)
    await context.close()
  },
  movil: async ({ navegadorMovil, baseURL, errores }, use) => {
    const context = await navegadorMovil.newContext({
      ...devices['Pixel 7'],
      viewport: { width: 360, height: 740 }, // el ancho mínimo que admite la interfaz
      baseURL,
    })
    const page = await context.newPage()
    await preparar(page, errores)
    await use(page)
    await context.close()
  },
})

// El PC crea la sala y el móvil escribe el código. Deja la solicitud pendiente de respuesta.
export async function pedirUnirse(pc: Page, movil: Page) {
  await pc.goto('/')
  await pc.getByRole('button', { name: 'Crear sala' }).click()
  const codigo = pc.getByText(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/)
  await expect(codigo).toBeVisible()
  await movil.goto('/')
  await movil.getByLabel(/^Código de la sala/).fill(await codigo.innerText())
  await movil.getByRole('button', { name: 'Unirme' }).click()
  await expect(pc.getByText('Un dispositivo quiere unirse')).toBeVisible()
}

export async function emparejar(pc: Page, movil: Page) {
  await pedirUnirse(pc, movil)
  await pc.getByRole('button', { name: 'Aceptar' }).click()
  for (const page of [pc, movil])
    await expect(page.getByText('Conectado', { exact: true })).toBeVisible()
}

export { expect }
