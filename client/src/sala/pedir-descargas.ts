import {
  AvisoError,
  folderDestination,
  hasFolderPicker,
  hasSavePicker,
  pickFolder,
  prepareDestination,
} from '../transferencia/transferencia'
import type { Descargas } from './descargas'
import type { FileItem } from './lista-compartida'

type Opciones = {
  descargas: Descargas
  archivos(): FileItem[]
  avisar(texto: string | null): void
}

const ANTERIOR_ABIERTO = 'Termina de elegir dónde guardar el archivo anterior'

const cancelado = (err: unknown) =>
  err instanceof DOMException && err.name === 'AbortError'

// Elige dónde guardar y encola. Las descargas se piden al otro dispositivo de una en una.
export function crearPeticiones({ descargas, archivos, avisar }: Opciones) {
  let picking = false // hay un diálogo de guardado abierto
  let generation = 0 // sube cuando se pierde el canal: lo que se estaba eligiendo ya no vale

  const libre = (f: FileItem) =>
    !f.mine && f.available && !descargas.tiene(f.id)
  const sigue = (id: string, gen: number) =>
    gen === generation && archivos().some((f) => f.id === id && f.available)

  // Debe llamarse directamente desde el clic: el diálogo de guardar necesita el gesto del usuario.
  const descargar = (id: string) => {
    const item = archivos().find((f) => f.id === id)
    if (!item || !libre(item)) return
    const dialog = hasSavePicker()
    if (dialog) {
      if (picking) return avisar(ANTERIOR_ABIERTO)
      picking = true
    }
    avisar(null)
    const gen = generation
    prepareDestination(item)
      .then((dest) => {
        if (!sigue(id, gen)) return descargas.descartar(dest, item.name)
        descargas.encolar(item, dest)
        descargas.siguiente()
      })
      .catch((err) => {
        if (cancelado(err)) return
        avisar(
          err instanceof AvisoError
            ? err.message
            : 'No se pudo abrir el destino del archivo',
        )
      })
      .finally(() => {
        if (dialog) picking = false
      })
  }

  // Pide todos los archivos disponibles del otro dispositivo. Debe llamarse directamente desde el clic.
  // Con selector de carpetas se elige una sola vez dónde guardar; sin selector (guardado en memoria) se pide uno a uno.
  const descargarTodo = async () => {
    const libres = () => archivos().filter(libre)
    if (!libres().length) return
    if (!hasFolderPicker()) {
      for (const f of libres()) descargar(f.id)
      return
    }
    if (picking) return avisar(ANTERIOR_ABIERTO)
    picking = true
    avisar(null)
    const gen = generation
    try {
      const dir = await pickFolder()
      let fallos = 0
      for (const item of libres()) {
        try {
          const dest = await folderDestination(dir, item)
          if (sigue(item.id, gen)) descargas.encolar(item, dest)
          else descargas.descartar(dest, item.name)
        } catch {
          fallos++
        }
      }
      if (fallos)
        avisar(
          `No se pudo preparar el guardado de ${fallos} ${fallos === 1 ? 'archivo' : 'archivos'}`,
        )
      descargas.siguiente()
    } catch (err) {
      if (!cancelado(err)) avisar('No se pudo abrir la carpeta elegida')
    } finally {
      picking = false
    }
  }

  return { descargar, descargarTodo, invalidar: () => void generation++ }
}
