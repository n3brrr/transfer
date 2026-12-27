// Controles de la pestaña Texto
export const foco =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento'
const boton = `h-11 rounded-lg px-4 text-sm font-medium ${foco}`
export const secundario = `${boton} border-2 border-acento text-tinta`
export const herramienta = `${boton} inline-flex items-center gap-1.5 border-2 border-borde text-tinta transition hover:border-acento hover:bg-superficie active:scale-95`
export const campo = `w-full rounded-lg border-2 border-borde bg-superficie px-3 text-base text-tinta ${foco}`
