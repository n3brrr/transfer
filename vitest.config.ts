import { defineConfig } from 'vitest/config'

// Los módulos con reglas delicadas no pueden perder cobertura. El resto se mide, pero no bloquea:
// la interfaz se comprueba con los e2e (docs/estrategia-tests.md).
const delicado = { statements: 90, branches: 85, functions: 80, lines: 90 }

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['client/src/**/*.{ts,tsx}', 'server/**/*.ts', 'shared/**/*.ts'],
      reporter: ['text', 'html'],
      thresholds: {
        'server/sala/*.ts': delicado,
        'shared/token/*.ts': delicado,
        'client/src/sala/mensajes.ts': delicado,
        'client/src/transferencia/trocear-y-recomponer.ts': delicado,
        'client/src/transferencia/validar-entrada.ts': delicado,
      },
    },
  },
})
