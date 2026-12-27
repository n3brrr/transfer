import {
  FileArchive,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  type LucideIcon,
} from 'lucide-react'

type Tipo = 'imagen' | 'video' | 'audio' | 'comprimido' | 'documento'

export function tipoDe(nombre: string, mime: string): Tipo {
  const ext = nombre.split('.').pop()?.toLowerCase() ?? ''
  if (mime.startsWith('image/')) return 'imagen'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  if (
    /zip|rar|7z|tar|gzip/.test(mime) ||
    ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'].includes(ext)
  )
    return 'comprimido'
  return 'documento'
}

const iconos = {
  documento: FileText,
  imagen: ImageIcon,
  video: Film,
  audio: Music,
  comprimido: FileArchive,
} satisfies Record<Tipo, LucideIcon>

export default function IconoArchivo({
  tipo,
  className = 'size-6',
}: {
  tipo: Tipo
  className?: string
}) {
  const Componente = iconos[tipo]
  return (
    <Componente aria-hidden="true" strokeWidth={1.7} className={className} />
  )
}
