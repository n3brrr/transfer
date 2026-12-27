import { Check, Trash2 } from 'lucide-react'
import type { FileItem } from '../sala/lista-compartida'
import type { Transfer } from '../sala/progreso'
import {
  formatEta,
  formatSize,
  memoryNotice,
} from '../transferencia/transferencia'
import { isDangerousName } from '../transferencia/validar-entrada'
import { icono, principal, secundario } from './estilos-archivos'
import IconoArchivo, { tipoDe } from './IconoArchivo'

type Props = {
  archivo: FileItem
  transferencia: Transfer | undefined
  hecho: Transfer['direction'] | undefined // acaba de terminar bien
  otro: string // nombre del otro dispositivo
  onDescargar(): void
  onCancelar(): void
  onQuitar(): void
}

function estado(t: Transfer): string {
  const porcentaje = `${Math.floor(t.fraction * 100)} %`
  if (t.state === 'queued') return 'En cola'
  if (t.state === 'paused') return `Pausada · ${porcentaje}`
  return t.direction === 'out'
    ? `Enviando… ${porcentaje}`
    : `Descargando… ${porcentaje}`
}

// «5,4 MB/s · quedan 12 s» mientras hay medida fiable; null si aún no la hay
function velocidad(t: Transfer, size: number): string | null {
  if (t.state !== 'active' || !t.rate || t.rate <= 0 || !size) return null
  return `${formatSize(t.rate * size)}/s · quedan ${formatEta((1 - t.fraction) / t.rate)}`
}

export default function FilaArchivo({
  archivo: f,
  transferencia: t,
  hecho,
  otro,
  onDescargar,
  onCancelar,
  onQuitar,
}: Props) {
  const porcentaje = t ? Math.floor(t.fraction * 100) : 0
  return (
    <li className="entra flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-3 sm:flex-row sm:items-center">
      <div
        className={`flex min-w-0 flex-1 items-start gap-3 ${f.available ? '' : 'opacity-60'}`}
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-crema text-acento">
          {f.thumb ? (
            <img
              src={f.thumb}
              alt=""
              className="size-11 rounded-xl object-cover"
            />
          ) : (
            <IconoArchivo tipo={tipoDe(f.name, f.mime)} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className="line-clamp-2 font-medium [overflow-wrap:anywhere]"
            title={f.name}
          >
            {f.name}
          </p>
          <p className="text-xs text-suave">
            {formatSize(f.size)} · {f.mine ? 'Este dispositivo' : otro}
            {!f.available && ' · No disponible'}
          </p>
          {!f.mine && isDangerousName(f.name) && (
            <p className="mt-1 text-xs font-medium text-acento-texto">
              Archivo ejecutable: ábrelo solo si lo esperabas y confías en el
              otro dispositivo
            </p>
          )}
          {!f.mine && f.available && !t && memoryNotice(f.size) && (
            <p className="mt-1 text-xs text-suave">{memoryNotice(f.size)}</p>
          )}
          {t && (
            <div className="mt-2">
              <p className="mb-1 text-xs font-medium">
                {estado(t)}
                {velocidad(t, f.size) && (
                  <span className="font-normal text-suave">
                    {' '}
                    · {velocidad(t, f.size)}
                  </span>
                )}
              </p>
              {t.state !== 'queued' && (
                <div
                  role="progressbar"
                  aria-label={estado(t)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={porcentaje}
                  className={`barra ${t.state === 'paused' ? 'barra-pausada' : ''}`}
                >
                  <div
                    className="barra-relleno"
                    style={{ width: `${porcentaje}%` }}
                  />
                </div>
              )}
            </div>
          )}
          {!t && hecho && (
            <p
              role="status"
              className="hecho mt-1 flex items-center gap-1 text-xs font-medium"
            >
              <Check
                className="size-4 text-ok"
                strokeWidth={3}
                aria-hidden="true"
              />
              {hecho === 'in' ? 'Descargado' : 'Enviado'}
            </p>
          )}
        </div>
      </div>
      {(t || f.mine || (f.available && !f.mine)) && (
        <div className="flex flex-wrap justify-end gap-2 sm:shrink-0 sm:flex-nowrap">
          {!f.mine && f.available && !t && (
            <button
              type="button"
              className={`${principal} flex-1 basis-32 sm:flex-none`}
              aria-label={`Descargar ${f.name}`}
              onClick={onDescargar}
            >
              Descargar
            </button>
          )}
          {t && (
            <button
              type="button"
              className={`${secundario} flex-1 basis-32 sm:flex-none`}
              aria-label={`Cancelar ${f.name}`}
              onClick={onCancelar}
            >
              Cancelar
            </button>
          )}
          {f.mine && (
            <button
              type="button"
              className={icono}
              aria-label={`Quitar ${f.name}`}
              title="Quitar archivo"
              onClick={onQuitar}
            >
              <Trash2 className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  )
}
