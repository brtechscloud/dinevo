import { BlobReader, ZipReader, type FileEntry } from '@zip.js/zip.js/lib/zip-core-native.js'
import { xmlRoot } from './ubl'

const MiB = 1024 * 1024
const maxXml = 2 * MiB
const maxEntries = 32

class ArchiveError extends Error {}

async function extractXml(entry: FileEntry) {
  // Enforce the size while expanding too. A central-directory size alone
  // cannot bound the output of an untrusted compressed stream.
  const bytes = new Uint8Array(entry.uncompressedSize)
  let written = 0
  const output = new WritableStream<Uint8Array>({
    write(chunk) {
      if (written + chunk.byteLength > bytes.length) throw new ArchiveError('Dimensiune XML incorectă în arhiva ZIP.')
      bytes.set(chunk, written)
      written += chunk.byteLength
    },
  })
  await entry.getData(output, { checkCrc32: true, checkOverlappingEntry: true })
  if (written !== bytes.length) throw new ArchiveError('Fișierul XML din arhivă este incomplet.')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new ArchiveError('Fișierul XML din arhivă trebuie să fie în UTF-8.')
  }
}

export async function documents(file: File) {
  if (!file.size || file.size > 10 * MiB) throw new ArchiveError('Alege o arhivă ZIP de cel mult 10 MB.')
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false, strictness: 'strict' })
  const files: string[] = []
  let count = 0
  let total = 0
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      if (++count > maxEntries) throw new ArchiveError('Arhiva depășește limita de 32 de intrări.')
      if (entry.directory || !/\.xml$/i.test(entry.filename)) continue
      if (entry.symlink || entry.encrypted) throw new ArchiveError('Alege o arhivă fără legături simbolice sau parolă.')
      if (entry.uncompressedSize > maxXml) throw new ArchiveError('Fiecare fișier XML poate avea cel mult 2 MB.')
      total += entry.uncompressedSize
      if (total > 2 * maxXml) throw new ArchiveError('Fișierele XML din arhivă depășesc împreună 4 MB.')
      files.push(await extractXml(entry))
    }
    return files
  } catch (reason) {
    if (reason instanceof ArchiveError) throw reason
    throw new Error('Arhiva ZIP este deteriorată sau incompatibilă. Descarcă din nou arhiva originală.')
  } finally {
    await reader.close()
  }
}

export async function archiveInvoice(file: File): Promise<Element> {
  // Identify the document by its root, not its name. Detached signatures
  // never supply invoice fields, regardless of their position in the ZIP.
  let invoice: Element | undefined
  for (const text of await documents(file)) {
    const root = xmlRoot(text)
    if (root.localName === 'CreditNote') throw new Error('Arhiva conține o notă de credit. Alege o factură obișnuită.')
    if (root.localName !== 'Invoice') continue
    if (invoice) throw new Error('Arhiva conține mai multe facturi. Încarcă o singură factură.')
    invoice = root
  }
  if (!invoice) throw new Error('Arhiva nu conține o factură XML UBL.')
  return invoice
}
