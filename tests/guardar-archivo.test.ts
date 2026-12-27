import { describe, expect, test } from 'vitest'
import {
  folderDestination,
  type Folder,
} from '../client/src/transferencia/transferencia'

// Carpeta falsa con el mismo contrato que showDirectoryPicker: getFileHandle sin `create` falla si no existe
class FakeFolder {
  files = new Map<string, string>()
  constructor(existing: Record<string, string> = {}) {
    this.files = new Map(Object.entries(existing))
  }
  async getFileHandle(name: string, options?: { create?: boolean }) {
    const { files } = this
    if (!files.has(name)) {
      if (!options?.create) throw new DOMException('no existe', 'NotFoundError')
      files.set(name, '')
    }
    return {
      getFile: async () => new File([files.get(name)!], name),
      remove: async () => void files.delete(name),
      // Como en el navegador: el archivo no cambia hasta close()
      async createWritable() {
        let draft = ''
        return {
          write: async (b: Blob) => void (draft += await b.text()),
          close: async () => void files.set(name, draft),
          abort: async () => {},
        }
      },
    }
  }
}

const item = (name: string, size = 4) => ({ name, size, mime: 'text/plain' })
const prepare = (dir: FakeFolder, name: string) =>
  folderDestination(dir as unknown as Folder, item(name))
const data = (text: string) =>
  new TextEncoder().encode(text).buffer as ArrayBuffer
const noop = () => {}

describe('saving into a folder', () => {
  test('writes the file once it is complete', async () => {
    const dir = new FakeFolder()
    const d = await (await prepare(dir, 'a.txt')).start(noop, noop)
    d.push(data('hola'))
    expect(dir.files.get('a.txt')).toBe('')
    await d.end()
    expect(dir.files.get('a.txt')).toBe('hola')
  })

  test('never overwrites: it looks for a free name', async () => {
    const dir = new FakeFolder({ 'a.txt': 'viejo', 'a (1).txt': 'viejo' })
    const d = await (await prepare(dir, 'a.txt')).start(noop, noop)
    d.push(data('hola'))
    await d.end()
    expect(Object.fromEntries(dir.files)).toEqual({
      'a.txt': 'viejo',
      'a (1).txt': 'viejo',
      'a (2).txt': 'hola',
    })
  })

  test('cancelling leaves nothing behind', async () => {
    const dir = new FakeFolder({ 'otro.txt': 'viejo' })
    const d = await (await prepare(dir, 'a.txt')).start(noop, noop)
    d.push(data('ho'))
    expect(await d.abort()).toBe(true)
    expect([...dir.files.keys()]).toEqual(['otro.txt'])
  })

  test('an incomplete file is discarded, not saved', async () => {
    const dir = new FakeFolder()
    const d = await (await prepare(dir, 'a.txt')).start(noop, noop)
    d.push(data('ho'))
    await expect(d.end()).rejects.toThrow('Tamaño incorrecto')
    expect(dir.files.size).toBe(0)
  })
})
