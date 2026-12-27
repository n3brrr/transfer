import { useEffect, useRef, useState } from 'react'

const MAX_SOLTADOS = 500
const SISTEMA = new Set(['.ds_store', 'thumbs.db', 'desktop.ini'])

const dosCifras = (n: number) => String(n).padStart(2, '0')

// Las capturas pegadas suelen llamarse "image.png": se les pone un nombre legible
function nombrarPegados(lista: File[]): File[] {
  const d = new Date()
  const fecha = `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}-${dosCifras(d.getHours())}${dosCifras(d.getMinutes())}`
  let n = 0
  return lista.map((f) => {
    if (
      !f.type.startsWith('image/') ||
      !(f.name === '' || /^image\.\w+$/i.test(f.name))
    )
      return f
    const ext = f.type.split('/')[1].replace('jpeg', 'jpg').replace(/\+.*/, '')
    n++
    return new File([f], `captura-${fecha}${n > 1 ? `-${n}` : ''}.${ext}`, {
      type: f.type,
      lastModified: f.lastModified,
    })
  })
}

const esCampoDeTexto = (el: EventTarget | null) =>
  el instanceof Element &&
  el.closest(
    'textarea, input, select, [contenteditable=""], [contenteditable="true"]',
  ) !== null

function leerLote(
  lector: FileSystemDirectoryReader,
): Promise<FileSystemEntry[]> {
  return new Promise((ok) => {
    const todo: FileSystemEntry[] = []
    const paso = () =>
      lector.readEntries(
        (lote) => {
          if (!lote.length) return ok(todo)
          todo.push(...lote)
          paso()
        },
        () => ok(todo),
      )
    paso()
  })
}

const leerArchivo = (e: FileSystemFileEntry) =>
  new Promise<File | null>((ok) => e.file(ok, () => ok(null)))

type Lectura = { archivos: File[]; truncado: boolean }

async function recorrer(entrada: FileSystemEntry, l: Lectura): Promise<void> {
  if (l.truncado) return
  try {
    if (entrada.isFile) {
      const f = await leerArchivo(entrada as FileSystemFileEntry)
      if (!f || SISTEMA.has(f.name.toLowerCase())) return
      if (l.archivos.length >= MAX_SOLTADOS) l.truncado = true
      else l.archivos.push(f)
    } else if (entrada.isDirectory) {
      for (const hijo of await leerLote(
        (entrada as FileSystemDirectoryEntry).createReader(),
      ))
        await recorrer(hijo, l)
    }
  } catch {
    // una entrada ilegible no impide seguir con las demás
  }
}

// Hay que pedir las entradas dentro del evento drop; después ya no valen
async function leerSoltado(dt: DataTransfer): Promise<Lectura> {
  const items = Array.from(dt.items ?? []).filter((i) => i.kind === 'file')
  const entradas = items.map((i) => ({
    entrada: i.webkitGetAsEntry?.() ?? null,
    archivo: i.getAsFile(),
  }))
  const l: Lectura = { archivos: [], truncado: false }
  if (!entradas.length) {
    l.archivos = Array.from(dt.files)
    return l
  }
  for (const { entrada, archivo } of entradas) {
    if (entrada) await recorrer(entrada, l)
    else if (archivo && !SISTEMA.has(archivo.name.toLowerCase()))
      l.archivos.push(archivo)
  }
  return l
}

// Añade lo que se pega o se suelta en cualquier punto de la página mientras `raiz` esté visible
export function useSoltarYPegar(
  raiz: React.RefObject<HTMLElement | null>,
  addFiles: (lista: File[]) => void,
) {
  const anadir = useRef(addFiles)
  anadir.current = addFiles
  const [encima, setEncima] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    // Archivos y Texto están montados a la vez: solo actúa la pestaña visible
    const visible = () =>
      raiz.current !== null && raiz.current.offsetParent !== null
    const traeArchivos = (e: DragEvent) =>
      e.dataTransfer?.types.includes('Files') ?? false
    let dentro = 0

    const onPaste = (e: ClipboardEvent) => {
      if (!visible() || esCampoDeTexto(e.target)) return
      const lista = Array.from(e.clipboardData?.files ?? [])
      if (!lista.length) return
      e.preventDefault()
      setAviso(null)
      anadir.current(nombrarPegados(lista))
    }
    const onDragEnter = (e: DragEvent) => {
      if (!visible() || !traeArchivos(e)) return
      dentro++
      setEncima(true)
    }
    const onDragLeave = () => {
      dentro = Math.max(0, dentro - 1)
      if (!dentro) setEncima(false)
    }
    const onDragOver = (e: DragEvent) => {
      if (visible() && traeArchivos(e)) e.preventDefault() // sin esto el navegador abriría el archivo
    }
    const onDrop = (e: DragEvent) => {
      dentro = 0
      setEncima(false)
      if (!visible() || !traeArchivos(e) || !e.dataTransfer) return
      e.preventDefault()
      setAviso(null)
      setLeyendo(true)
      leerSoltado(e.dataTransfer)
        .then(({ archivos, truncado }) => {
          if (archivos.length) anadir.current(archivos)
          if (truncado)
            setAviso(
              `Solo se añadieron los primeros ${MAX_SOLTADOS} archivos; el resto se omitió.`,
            )
          else if (!archivos.length)
            setAviso('No se encontraron archivos para añadir.')
        })
        .catch(() => setAviso('No se pudo leer lo que soltaste.'))
        .finally(() => setLeyendo(false))
    }

    document.addEventListener('paste', onPaste)
    document.addEventListener('dragenter', onDragEnter)
    document.addEventListener('dragleave', onDragLeave)
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('drop', onDrop)
    return () => {
      document.removeEventListener('paste', onPaste)
      document.removeEventListener('dragenter', onDragEnter)
      document.removeEventListener('dragleave', onDragLeave)
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('drop', onDrop)
    }
  }, [raiz])

  return { encima, leyendo, aviso, borrarAviso: () => setAviso(null) }
}
