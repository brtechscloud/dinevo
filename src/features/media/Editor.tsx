import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, ImagePlus, Trash2 } from 'lucide-react'
import type { Json } from '../../shared/api/database.types'
import { IconButton } from '../../shared/ui/IconButton'
import { editable, jpeg, type Kind, type Thumbnail } from './api'
import { preparePhoto } from './encode'
import { PhotoViewer, type Photo } from './Gallery'

function useEditor(kind: Kind, id?: string) {
  const [original, setOriginal] = useState<Thumbnail[]>([])
  const [photos, setPhotos] = useState<Photo[]>([])
  const [loading, setLoading] = useState(!!id)
  const [loadError, setLoadError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState('')
  const limit = kind === 'product' ? 1 : 8
  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true)
    setLoadError(false)
    editable(id, kind, signal).then(saved => {
      if (signal.aborted) return
      setOriginal(saved)
      setPhotos(saved)
    }).catch(() => { if (!signal.aborted) setLoadError(true) })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, kind, retry])

  async function add(files: File[]) {
    if (!files.length || loading || preparing || loadError) return
    if (files.length > (limit === 1 ? 1 : limit - photos.length)) {
      setError('Poți păstra cel mult opt fotografii. Alege mai puține fișiere.')
      return
    }
    setError('')
    setPreparing(true)
    try {
      const next: Photo[] = limit === 1 ? [] : [...photos]
      // Decode one file at a time to bound memory use on phones.
      for (const file of files) next.push(await preparePhoto(file))
      setPhotos(next)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut pregăti fotografia.')
    } finally {
      setPreparing(false)
    }
  }

  const changed = original.length !== photos.length || photos.some((item, index) => item.id !== original[index]?.id)
  const change: Json | undefined = changed ? {
    expected: original.map(item => item.id),
    items: photos.map((image): Json => image.photo ? { thumb: image.thumb, photo: image.photo } : { id: image.id }),
  } : undefined
  return {
    photos, limit, add, error, loadError, change, loading, preparing, busy: preparing || loading,
    reload() { setPhotos(original); setError(''); setRetry(value => value + 1) },
    savedTarget: !!id,
    reset() { setPhotos(original); setError('') },
    remove(item: Photo) { setPhotos(photos.filter(image => image !== item)); setError('') },
    cover(item: Photo) { setPhotos([item, ...photos.filter(image => image !== item)]) },
  }
}

export const useProductMedia = (id?: string) => useEditor('product', id)
export const usePointMedia = (id?: string) => useEditor('point', id)

type Props = { media: ReturnType<typeof useEditor> }

function Picker({ media }: Props) {
  const device = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    void media.add(files)
  }
  const replacing = media.limit === 1 && media.photos.length > 0
  return <div className="media-actions">
    <input ref={device} hidden type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"
      multiple={media.limit > 1} onChange={choose} />
    <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={choose} />
    <button className="media-choice" type="button" onClick={() => device.current?.click()}><ImagePlus />
      {replacing ? 'Schimbă fotografia' : media.limit > 1 ? 'Alege fotografii' : 'Alege fotografia'}
    </button>
    <button className="media-choice" type="button" onClick={() => camera.current?.click()}><Camera />Fă o poză</button>
  </div>
}

export function MediaEditor({ media }: Props) {
  const [preview, setPreview] = useState<number>()
  const multiple = media.limit > 1
  return <fieldset className="media-editor" disabled={media.busy} aria-busy={media.busy}>
    <legend>{multiple ? 'Galerie publică' : 'Fotografie'}</legend>
    {media.loading ? <p role="status">Se încarcă fotografiile…</p>
      : media.loadError ? <div className="media-actions">
        <p role="alert">Nu am putut citi fotografiile. La salvare rămân cele existente.</p>
        <button type="button" className="text-button" onClick={media.reload}>Reîncarcă fotografiile</button>
      </div> : <>
        {media.photos.length > 0 && <ul>
          {media.photos.map((image, index) => <li key={image.id}>
            <button type="button" className="media-thumb" aria-label={'Mărește fotografia ' + (index + 1)}
              onClick={() => setPreview(index)}><img src={jpeg(image.thumb)} alt="" /></button>
            {multiple && (index === 0 ? <strong>Copertă</strong>
              : <button className="text-button" type="button" onClick={() => media.cover(image)}>Alege coperta</button>)}
            <IconButton label={'Șterge fotografia ' + (index + 1)} onClick={() => media.remove(image)}><Trash2 /></IconButton>
          </li>)}
        </ul>}
        {media.preparing ? <p role="status">Se optimizează fotografiile…</p>
          : (!multiple || media.photos.length < media.limit) && <Picker media={media} />}
        <small>{multiple ? 'Până la opt fotografii vizibile la rezervare. ' : ''}Maximum 20 MB pe fișier.</small>
        {media.error && <p className="error" role="alert">{media.error}</p>}
        {media.change !== undefined && <small>{media.photos.length
          ? 'Fotografiile se actualizează la salvare.' : 'La salvare se șterg fotografiile încărcate.'}</small>}
        {media.savedTarget && <button className="text-button" type="button"
          onClick={() => {
            if (media.change === undefined || window.confirm('Renunți la schimbările nesalvate ale fotografiilor?')) media.reload()
          }}>{multiple ? 'Reîncarcă galeria salvată' : 'Reîncarcă fotografia salvată'}</button>}
        {!media.savedTarget && media.change !== undefined && <button type="button" className="text-button"
          onClick={media.reset}>Renunță la fotografii</button>}
        {preview !== undefined && media.photos[preview] && <PhotoViewer images={media.photos} initial={preview}
          title="Previzualizare" close={() => setPreview(undefined)} />}
      </>}
  </fieldset>
}
