import { useEffect, useRef, useState } from 'react'
import type { Transfer } from '../sala/progreso'
import type { Sala } from '../sala/use-sala'

// Cuando una transferencia termina bien (no la cancelaron, no falló, el archivo sigue en la lista)
// se muestra "Descargado"/"Enviado" unos segundos
export function useCompletados(
  sala: Sala,
  cancelados: React.RefObject<Set<string>>,
) {
  const previo = useRef(sala.transfers)
  const aviso = useRef(sala.notice)
  const [hechos, setHechos] = useState<Record<string, Transfer['direction']>>(
    {},
  )

  useEffect(() => {
    const nuevos: Record<string, Transfer['direction']> = {}
    for (const [id, t] of Object.entries(previo.current)) {
      const cancelado = cancelados.current.delete(id)
      const bien =
        !sala.transfers[id] &&
        !cancelado &&
        t.state === 'active' &&
        sala.notice === aviso.current
      if (bien && sala.files.some((f) => f.id === id)) nuevos[id] = t.direction
    }
    previo.current = sala.transfers
    aviso.current = sala.notice
    const ids = Object.keys(nuevos)
    if (!ids.length) return
    setHechos((h) => ({ ...h, ...nuevos }))
    navigator.vibrate?.(20) // una vibración corta en móviles que lo permiten
    window.setTimeout(
      () =>
        setHechos((h) => {
          const resto = { ...h }
          for (const id of ids) delete resto[id]
          return resto
        }),
      3500,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- compara dos momentos: solo cuenta cuando cambian las transferencias
  }, [sala.transfers])

  return hechos
}
