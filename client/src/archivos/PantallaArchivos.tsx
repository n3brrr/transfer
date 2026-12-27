import { useRef } from 'react'
import { Smartphone, Upload } from 'lucide-react'
import type { Sala } from '../sala/use-sala'
import {
  hasFolderPicker,
  hasSavePicker,
  isMobile,
} from '../transferencia/transferencia'
import { principal } from './estilos-archivos'
import FilaArchivo from './FilaArchivo'
import IconoArchivo from './IconoArchivo'
import { useSoltarYPegar } from './soltar-y-pegar'
import { useCompletados } from './use-completados'

const movil = isMobile()

export default function Archivos({ sala }: { sala: Sala }) {
  const cancelados = useRef(new Set<string>()) // cancelaciones hechas por el usuario
  const hechos = useCompletados(sala, cancelados)
  const raiz = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const { encima, leyendo, aviso, borrarAviso } = useSoltarYPegar(
    raiz,
    sala.addFiles,
  )
  const transfiriendo = Object.keys(sala.transfers).length > 0
  // Descargar todos: con selector de carpetas, o sin selector de guardado (memoria); con solo uno de archivo sueltos no cabe
  const pendientes = sala.files.filter(
    (f) => !f.mine && f.available && !sala.transfers[f.id],
  ).length
  const puedeTodos = pendientes >= 2 && (hasFolderPicker() || !hasSavePicker())

  const avisos = [sala.notice, aviso].filter(Boolean) as string[]
  const mostrarConsejo =
    movil && transfiriendo && !sala.notice?.startsWith('Mantén la pantalla')

  return (
    <section ref={raiz}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`mb-1 flex min-h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta ${encima ? 'border-acento-texto bg-superficie text-acento-texto' : 'border-borde bg-superficie/60 hover:bg-superficie'}`}
      >
        <Upload
          strokeWidth={1.8}
          aria-hidden="true"
          className={`size-9 text-acento transition-transform duration-200 ${encima ? '-translate-y-1.5 scale-125' : ''}`}
        />
        {leyendo
          ? 'Leyendo archivos…'
          : movil
            ? 'Toca para añadir archivos'
            : encima
              ? 'Suéltalos para añadirlos'
              : 'Suelta archivos aquí o pulsa para añadir'}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          borrarAviso()
          sala.addFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      {!movil && (
        <p className="mb-3 text-center text-xs text-suave">
          También puedes soltar carpetas o pegar con Ctrl+V
        </p>
      )}
      {movil && <div className="mb-3" />}

      <div role="status" aria-live="polite">
        {avisos.map((texto) => (
          <p
            key={texto}
            className="mb-3 rounded-xl border border-acento-texto bg-superficie px-3 py-2 text-sm text-acento-texto [overflow-wrap:anywhere]"
          >
            {texto}
          </p>
        ))}
      </div>

      {mostrarConsejo && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-superficie px-3 py-2 text-sm">
          <Smartphone
            strokeWidth={1.8}
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-acento"
          />
          Mantén la pantalla encendida mientras dura la transferencia
        </p>
      )}

      {sala.files.length === 0 ? (
        <div className="rounded-2xl border border-borde bg-superficie px-4 py-8 text-center">
          <IconoArchivo
            tipo="documento"
            className="mx-auto mb-2 size-10 text-borde"
          />
          <p className="font-medium">Aún no hay archivos</p>
          <p className="mt-1 text-sm text-suave">
            Los que añadas aquí o en el otro dispositivo aparecerán en esta
            lista.
          </p>
        </div>
      ) : (
        <>
          {puedeTodos && (
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                className={principal}
                onClick={() => void sala.downloadAll()}
              >
                Descargar todos ({pendientes})
              </button>
            </div>
          )}
          <ul className="flex flex-col gap-3">
            {sala.files.map((f) => (
              <FilaArchivo
                key={f.id}
                archivo={f}
                transferencia={sala.transfers[f.id]}
                hecho={hechos[f.id]}
                otro={sala.peerName ?? 'Otro dispositivo'}
                onDescargar={() => sala.download(f.id)}
                onCancelar={() => {
                  cancelados.current.add(f.id)
                  sala.cancelDownload(f.id)
                }}
                onQuitar={() => sala.removeFile(f.id)}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
