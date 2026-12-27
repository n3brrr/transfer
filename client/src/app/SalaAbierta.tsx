import { lazy, Suspense, useState } from 'react'
import Archivos from '../archivos/PantallaArchivos'
import { useSala } from '../sala/use-sala'
import Header, { type Pestana } from './CabeceraPestanas'
import { useAvisoTitulo } from './use-aviso-titulo'
// La pestaña Texto lleva highlight.js: se descarga aparte para que Inicio cargue más rápido
const Texto = lazy(() => import('../texto/PantallaTexto'))

// Pantalla con la sala abierta: cabecera y las pestañas Archivos y Texto
export default function SalaAbierta({
  channel,
  onSalir,
}: {
  channel: RTCDataChannel
  onSalir(): void
}) {
  const sala = useSala(channel)
  const [pestana, setPestana] = useState<Pestana>('archivos')
  useAvisoTitulo(
    sala.files.filter((f) => !f.mine).length +
      sala.texts.filter((t) => !t.mine).length,
  )

  // Salir cierra la sala para los dos: si hay algo transfiriéndose, se pide confirmación
  function salir() {
    if (
      Object.keys(sala.transfers).length > 0 &&
      !confirm(
        'Hay transferencias en curso y se cancelarán. ¿Salir de la sala?',
      )
    )
      return
    onSalir()
  }

  function renombrar() {
    const nuevo = prompt(
      'Nombre de este dispositivo (lo verá el otro):',
      sala.myName,
    )
    if (nuevo !== null) sala.setMyName(nuevo)
  }

  return (
    <div className="min-h-dvh">
      <Header
        pestana={pestana}
        onPestana={setPestana}
        connected={sala.connected}
        name={sala.myName}
        onRename={renombrar}
        onSalir={salir}
      />
      <main className="gutter mx-auto w-full max-w-2xl pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {/* Las dos pestañas siguen montadas para no perder lo que se esté escribiendo */}
        <div
          id="panel-archivos"
          role="tabpanel"
          aria-labelledby="tab-archivos"
          hidden={pestana !== 'archivos'}
        >
          <Archivos sala={sala} />
        </div>
        <div
          id="panel-texto"
          role="tabpanel"
          aria-labelledby="tab-texto"
          hidden={pestana !== 'texto'}
        >
          <Suspense fallback={null}>
            <Texto sala={sala} />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
