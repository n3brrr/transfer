import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { TextItem } from '../sala/lista-compartida'
import type { Sala } from '../sala/use-sala'
import { detectar } from './resaltado-sintaxis'

const MAX_BYTES = 1024 * 1024
const AVISO_BYTES = 800 * 1024 // a partir de aquí se avisa de que se acerca el límite

type Borrador = { contenido: string; formato: string; manual: boolean }

// Formulario de la pestaña Texto: lo que se escribe, su formato y el fragmento que se está editando
export function useEditorTexto(sala: Sala) {
  const [contenido, setContenido] = useState('')
  const [formato, setFormato] = useState('text')
  const [manual, setManual] = useState(false) // el usuario eligió el formato: no se toca solo
  const [detectado, setDetectado] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const formulario = useRef<HTMLDivElement>(null)
  const borrador = useRef<Borrador | null>(null) // lo que había escrito antes de editar un fragmento
  const temporizador = useRef(0)

  const bytes = useMemo(() => new Blob([contenido]).size, [contenido])
  const demasiado = bytes > MAX_BYTES
  const cerca = bytes >= AVISO_BYTES && !demasiado
  const vacio = !contenido.trim()

  // La altura del área sigue al contenido (con tope en CSS); oculta mide 0 y se deja como está
  function ajustar() {
    const el = area.current
    if (!el || el.scrollHeight === 0) return
    const arriba = el.scrollTop
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 4}px`
    el.scrollTop = arriba
  }
  useLayoutEffect(ajustar, [contenido])
  useEffect(() => {
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [])

  // Detección automática: sin prisa (300 ms tras la última pulsación) y solo si no se eligió a mano
  useEffect(() => {
    if (manual) return
    if (vacio) {
      setFormato('text')
      setDetectado(false)
      return
    }
    const t = window.setTimeout(() => {
      const f = detectar(contenido)
      setFormato(f)
      setDetectado(f !== 'text')
    }, 300)
    return () => clearTimeout(t)
  }, [contenido, manual, vacio])

  // Si el fragmento que se edita desaparece, se sale de la edición
  useEffect(() => {
    if (editando && !sala.texts.some((t) => t.id === editando)) restaurar()
  }, [sala.texts, editando])

  useEffect(() => () => clearTimeout(temporizador.current), [])

  function avisar(texto: string) {
    setAviso(texto)
    clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => setAviso(''), 2500)
  }

  // Vuelve al borrador anterior (o deja el formulario vacío)
  function restaurar() {
    const b = borrador.current ?? {
      contenido: '',
      formato: 'text',
      manual: false,
    }
    borrador.current = null
    setEditando(null)
    setContenido(b.contenido)
    setFormato(b.formato)
    setManual(b.manual)
    setDetectado(false)
  }

  function editar(item: TextItem) {
    if (editando === null)
      borrador.current = vacio ? null : { contenido, formato, manual }
    setEditando(item.id)
    setContenido(item.content)
    setFormato(item.format)
    setManual(true)
    setDetectado(false)
    formulario.current?.scrollIntoView({ block: 'start' })
    area.current?.focus({ preventScroll: true })
  }

  function quitar(id: string) {
    if (editando === id) restaurar()
    sala.removeText(id)
  }

  // "Pegar" solo existe donde el navegador deja leer el portapapeles (HTTPS)
  const puedePegar =
    typeof navigator !== 'undefined' && !!navigator.clipboard?.readText

  function limpiar() {
    setContenido('')
    if (!editando) {
      setManual(false)
      setFormato('text')
    }
    setDetectado(false)
    area.current?.focus()
  }

  async function pegar() {
    try {
      const texto = await navigator.clipboard.readText()
      if (!texto) return avisar('El portapapeles está vacío')
      const el = area.current
      const ini = el?.selectionStart ?? contenido.length
      const fin = el?.selectionEnd ?? ini
      setContenido(contenido.slice(0, ini) + texto + contenido.slice(fin))
      area.current?.focus()
    } catch {
      avisar('No se pudo leer el portapapeles')
    }
  }

  // Quita todos los fragmentos de este dispositivo (los del otro no se tocan)
  function vaciar() {
    if (
      !confirm(
        '¿Quitar todos tus textos de la lista? El otro dispositivo también dejará de verlos.',
      )
    )
      return
    if (editando && sala.texts.some((t) => t.id === editando && t.mine))
      restaurar()
    for (const t of sala.texts) if (t.mine) sala.removeText(t.id)
  }

  function anadir() {
    if (vacio || demasiado) return
    const f = manual ? formato : detectar(contenido) // por si se pulsa antes de que acabe la espera
    if (editando) sala.removeText(editando)
    sala.addText(f, contenido)
    avisar(editando ? 'Cambios guardados' : 'Añadido')
    restaurar()
  }

  return {
    area,
    formulario,
    contenido,
    setContenido,
    formato,
    elegirFormato(f: string) {
      setFormato(f)
      setManual(true)
      setDetectado(false)
    },
    autodetectado: detectado && !manual,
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
  }
}
