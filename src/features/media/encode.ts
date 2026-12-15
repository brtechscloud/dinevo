import { newId } from '../../shared/id'
// Only locally re-encoded pixels leave the device. Never send the source file or EXIF metadata.
async function encode(source: HTMLImageElement, edge: number, limit: number, quality: number) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Acest browser nu permite optimizarea fotografiei.')
  const { naturalWidth: width, naturalHeight: height } = source
  let scale = Math.min(1, edge / Math.max(width, height))
  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob || blob.type !== 'image/jpeg') break
    if (blob.size <= limit) return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(new Error('Nu am putut citi fotografia.'))
      reader.readAsDataURL(blob)
    })
    scale *= .8
    quality -= .04
  }
  throw new Error('Fotografia nu a putut fi optimizată. Alege un fișier mai mic.')
}

export async function preparePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif'].includes(file.type)) {
    throw new Error('Alege o fotografie JPEG, PNG, WebP, HEIC sau AVIF.')
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('Alege o fotografie de cel mult 20 MB.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    try { await image.decode() } catch {
      throw new Error('Browserul nu poate deschide fotografia. Încearcă un fișier JPEG.')
    }
    if (image.naturalWidth * image.naturalHeight > 64000000) {
      throw new Error('Fotografia depășește 64 de megapixeli. Alege o versiune mai mică.')
    }
    const photo = await encode(image, 1440, 320 * 1024, .84)
    const thumb = await encode(image, 224, 18 * 1024, .76)
    return { id: newId(), photo, thumb }
  } finally {
    URL.revokeObjectURL(url)
  }
}
