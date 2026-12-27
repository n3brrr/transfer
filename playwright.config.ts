import { defineConfig } from '@playwright/test'

const PORT = 8090

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './tmp/e2e',
  // De uno en uno: el servidor admite 10 salas por minuto e IP, y todos los tests comparten IP
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  timeout: 90_000, // mover 60 MB entre dos navegadores tarda
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  // Se prueba lo que se despliega: la web compilada, servida por el servidor real con su CSP
  webServer: {
    command: 'pnpm build && pnpm start',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: false,
  },
})
