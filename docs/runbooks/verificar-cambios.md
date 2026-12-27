# Runbook: verificar cambios

## Verificación automática (siempre)

```
pnpm verify
```

Ejecuta, en este orden: `typecheck` (tipos), `lint` (Prettier, ESLint y chequeo de arquitectura), `test:coverage` (Vitest) y los dos builds (`build` y `build:server`). Si cualquiera falla, el cambio no se commitea.

Estado de cada paso y qué comprueba realmente:

| Paso            | Qué comprueba                                  | Límite                                                                     |
| --------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| `typecheck`     | Tipos de todo el proyecto.                     | No detecta fallos en tiempo de ejecución.                                  |
| `lint`          | Formato, ESLint y dependencias entre features. | ESLint detecta fallos comunes, no de lógica.                               |
| `test:coverage` | Vitest con cobertura.                          | No cubre la interfaz ni WebRTC. Falla si baja la cobertura de lo delicado. |
| `build`         | Compila el cliente con Vite.                   | Detecta imports rotos, no comportamiento.                                  |
| `build:server`  | Compila el servidor.                           | Igual que el anterior.                                                     |

## Con dos navegadores (cuando afecta a la interfaz o a la conexión)

`pnpm test:e2e` prueba los flujos principales con dos navegadores de verdad. Qué cubre: `docs/estrategia-tests.md`.

## Verificación manual (lo que el e2e no cubre)

1. `pnpm dev:server` y `pnpm dev:client`, o `pnpm build && pnpm start` para probar lo que se va a desplegar.
2. Probar con dos dispositivos o dos ventanas: crear sala, unirse, enviar un archivo y un texto, descargar.
3. Revisar la consola del navegador: no debe haber errores de CSP ni de imports.
4. Comprobar la vista a 360 px de ancho (DevTools, modo móvil).

Navegar a mano con Chrome y sacar capturas gasta muchos tokens: solo cuando el usuario lo pida, en una pasada final o para la prueba que lleva el PR de un cambio de interfaz. Esto no afecta a `pnpm test:e2e`.

## Antes del commit

- `tmp/` vacía o inexistente.
- Solo los archivos del cambio, añadidos por ruta (nunca `git add .`).
- Formato con `pnpm format` si `pnpm lint` falla por Prettier.
