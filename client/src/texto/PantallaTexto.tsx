import { ClipboardPaste, Eraser, Trash2 } from 'lucide-react'
import type { Sala } from '../sala/use-sala'
import { FORMATOS, nombreFormato } from '../transferencia/formatos'
import { formatSize } from '../transferencia/transferencia'
import { campo, foco, herramienta, secundario } from './estilos-texto'
import Fragmento from './Fragmento'
import { useEditorTexto } from './use-editor-texto'

export default function Texto({ sala }: { sala: Sala }) {
  const {
    area,
    formulario,
    contenido,
    setContenido,
    formato,
    elegirFormato,
    autodetectado,
    editando,
    aviso,
    bytes,
    demasiado,
    cerca,
    vacio,
    puedePegar,
    pegar,
    limpiar,
    restaurar,
    editar,
    quitar,
    vaciar,
    anadir,
  } = useEditorTexto(sala)

  return (
    <section>
      <div ref={formulario} className="mb-5 scroll-mt-3">
        {editando && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-superficie p-2 pl-3">
            <span className="text-sm font-medium">Editando un fragmento</span>
            <button className={secundario} onClick={restaurar}>
              Cancelar edición
            </button>
          </div>
        )}
        {(puedePegar || !vacio) && (
          <div className="mb-2 flex justify-end gap-2">
            {puedePegar && (
              <button
                type="button"
                className={herramienta}
                aria-label="Pegar desde el portapapeles"
                onClick={pegar}
              >
                <ClipboardPaste className="size-4" aria-hidden="true" />
                Pegar
              </button>
            )}
            {!vacio && (
              <button
                type="button"
                className={`${herramienta} hecho`}
                aria-label="Limpiar el texto"
                onClick={limpiar}
              >
                <Eraser className="size-4" aria-hidden="true" />
                Limpiar
              </button>
            )}
          </div>
        )}
        <textarea
          ref={area}
          aria-label="Texto para compartir"
          className={`${campo} mb-1 max-h-[45dvh] min-h-36 resize-none py-3 font-mono text-base leading-6`}
          placeholder="Pega o escribe aquí…"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={contenido}
          onChange={(e) => setContenido(e.target.value)}
        />
        <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 text-sm">
          <p role="status" className="min-h-5 opacity-75">
            {aviso ||
              (autodetectado
                ? `Formato detectado automáticamente: ${nombreFormato(formato)}`
                : '')}
          </p>
          {!vacio && (
            <p className={demasiado || cerca ? 'font-medium' : 'opacity-75'}>
              {formatSize(bytes)} de 1 MB
            </p>
          )}
        </div>
        {demasiado && (
          <p
            role="alert"
            className="mb-3 rounded-lg border-2 border-acento bg-superficie p-3 text-sm font-medium"
          >
            Texto demasiado grande: el máximo es 1 MB. Divídelo en partes más
            pequeñas.
          </p>
        )}
        {cerca && (
          <p className="mb-3 rounded-lg border-2 border-borde bg-superficie p-3 text-sm">
            Te acercas al límite de 1 MB.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <select
            aria-label="Formato"
            className={`${campo} h-12 sm:w-48`}
            value={formato}
            onChange={(e) => elegirFormato(e.target.value)}
          >
            {FORMATOS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nombre}
              </option>
            ))}
          </select>
          <button
            className={`h-12 rounded-lg bg-acento-texto px-4 text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:ml-auto sm:px-10 ${foco}`}
            disabled={vacio || demasiado}
            onClick={anadir}
          >
            {editando ? 'Guardar' : 'Añadir'}
          </button>
        </div>
      </div>

      {sala.texts.length === 0 ? (
        <p className="text-center text-sm opacity-75">
          Aún no hay textos. Lo que añadas aquí lo verá el otro dispositivo.
        </p>
      ) : (
        <>
          {sala.texts.some((t) => t.mine) && (
            <div className="mb-3 flex justify-end">
              <button type="button" className={herramienta} onClick={vaciar}>
                <Trash2 className="size-4" aria-hidden="true" />
                Vaciar mis textos
              </button>
            </div>
          )}
          <ul className="flex flex-col gap-3">
            {sala.texts.map((t) => (
              <Fragmento
                key={t.id}
                item={t}
                origen={
                  t.mine
                    ? 'Este dispositivo'
                    : (sala.peerName ?? 'Otro dispositivo')
                }
                editando={editando === t.id}
                onEditar={() => editar(t)}
                onQuitar={() => quitar(t.id)}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
