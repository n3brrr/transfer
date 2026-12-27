import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Trash2 } from 'lucide-react'
import { copiarTexto } from '../portapapeles/portapapeles'
import type { TextItem } from '../sala/lista-compartida'
import { nombreFormato } from '../transferencia/formatos'
import { foco, secundario } from './estilos-texto'
import { resaltar } from './resaltado-sintaxis'

const MAX_RESALTADO = 100_000 // más de esto se muestra sin resaltar
const LINEAS_PLEGADO = 12
const CARACTERES_PLEGADO = 1000 // texto corrido sin saltos de línea también se pliega

type Props = {
  item: TextItem
  origen: string // de qué dispositivo viene (nombre del otro, o «Este dispositivo»)
  editando: boolean
  onEditar(): void
  onQuitar(): void
}

// Un texto compartido, con sus botones
export default function Fragmento({
  item,
  origen,
  editando,
  onEditar,
  onQuitar,
}: Props) {
  const [copia, setCopia] = useState<'ok' | 'error' | null>(null)
  const [abierto, setAbierto] = useState(false)
  const temporizador = useRef(0)
  useEffect(() => () => clearTimeout(temporizador.current), [])

  const esTexto = item.format === 'text'
  // highlight.js escapa el HTML del contenido: es la única salida que se inyecta
  const html = useMemo(
    () => resaltar(item.content, item.format, MAX_RESALTADO),
    [item.content, item.format],
  )
  const lineas = useMemo(() => item.content.split('\n').length, [item.content])
  const largo =
    lineas > LINEAS_PLEGADO || item.content.length > CARACTERES_PLEGADO
  const plegado = largo && !abierto
  const nombre = nombreFormato(item.format)

  async function alCopiar() {
    const ok = await copiarTexto(item.content)
    setCopia(ok ? 'ok' : 'error')
    clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => setCopia(null), 2000)
  }

  const bloque = esTexto
    ? 'border border-borde bg-crema text-sm text-tinta whitespace-pre-wrap break-words'
    : 'bg-tinta font-mono text-[13px] text-crema whitespace-pre'

  return (
    <li
      className={`entra min-w-0 rounded-xl bg-superficie p-3 ${editando ? 'ring-2 ring-acento' : ''}`}
    >
      <p className="text-sm opacity-75">
        {nombre} · {origen}
        {editando && ' · Editando'}
      </p>
      <div className="relative my-2">
        <pre
          tabIndex={0}
          role="region"
          aria-label={`Contenido del fragmento (${nombre})`}
          className={`rounded-lg p-3 leading-5 ${bloque} ${foco} ${plegado ? 'max-h-[16.5rem] overflow-x-auto overflow-y-hidden' : 'max-h-[70dvh] overflow-auto'}`}
        >
          {html === null ? (
            item.content
          ) : (
            <code dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </pre>
        {plegado && (
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-12 rounded-b-lg bg-linear-to-t to-transparent ${esTexto ? 'from-crema' : 'from-tinta'}`}
          />
        )}
      </div>
      {largo && (
        <button
          className={`${secundario} mb-2 w-full`}
          aria-expanded={abierto}
          onClick={() => setAbierto(!abierto)}
        >
          {abierto
            ? 'Ver menos'
            : `Ver todo (${lineas} ${lineas === 1 ? 'línea' : 'líneas'})`}
        </button>
      )}
      <div className="flex gap-2">
        <button
          className={`${secundario} flex-1 sm:flex-none sm:px-6`}
          aria-label={`Copiar fragmento ${nombre}`}
          onClick={alCopiar}
        >
          {/* Las dos etiquetas ocupan el mismo sitio para que el botón no cambie de ancho */}
          <span className="grid">
            <span
              className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 ${copia === 'ok' ? 'invisible' : ''}`}
            >
              <Copy className="size-4" aria-hidden="true" />
              Copiar
            </span>
            <span
              className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 ${copia === 'ok' ? 'hecho' : 'invisible'}`}
              aria-hidden="true"
            >
              <Check className="size-4 text-ok" strokeWidth={3} />
              Copiado
            </span>
          </span>
        </button>
        {item.mine && (
          <>
            <button
              className={`${secundario} flex-1 disabled:opacity-50 sm:flex-none sm:px-6`}
              aria-label={`Editar fragmento ${nombre}`}
              disabled={editando}
              onClick={onEditar}
            >
              Editar
            </button>
            <button
              className={`${secundario} flex flex-1 items-center justify-center transition active:scale-95 sm:flex-none sm:px-6`}
              aria-label={`Quitar fragmento ${nombre}`}
              title="Quitar fragmento"
              onClick={onQuitar}
            >
              <Trash2 className="size-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      <p
        role="status"
        className={copia === 'error' ? 'mt-2 text-sm font-medium' : 'sr-only'}
      >
        {copia === 'ok'
          ? 'Copiado'
          : copia === 'error'
            ? 'No se pudo copiar. Selecciona el texto y cópialo a mano.'
            : ''}
      </p>
    </li>
  )
}
