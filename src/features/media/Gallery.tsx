import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import { fullPhoto, gallery, jpeg, thumbnails, type Kind, type Thumbnail } from './api'

const Covers = createContext<ReadonlyMap<string, Thumbnail>>(new Map())

type Props = { slug: string, kind: Kind, revision?: string | number, children: ReactNode }

export function MediaThumbnails({ slug, kind, revision, children }: Props) {
  const [images, setImages] = useState<ReadonlyMap<string, Thumbnail>>(new Map())
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    thumbnails(slug, kind, signal).then(result => {
      if (!signal.aborted) setImages(result)
    }).catch(() => {
      if (!signal.aborted) setImages(new Map())
    })
    return () => controller.abort()
  }, [slug, kind, revision])
  return <Covers.Provider value={images}>{children}</Covers.Provider>
}

export type Photo = Thumbnail & { photo?: string }
type ViewProps = { images: Photo[], initial: number, title: string, close: () => void }

// Booking and editor views can already be modal. Scope Escape and naming to this dialog.
export function PhotoViewer({ images, initial, title, close }: ViewProps) {
  const modal = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(initial)
  const [loaded, setLoaded] = useState<Map<string, string>>(new Map())
  const [failed, setFailed] = useState('')
  const selected = images[index]
  const source = selected.photo ? jpeg(selected.photo) : loaded.get(selected.id)
  const move = (offset: number) => setIndex(current => (current + offset + images.length) % images.length)
  useLayoutEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (source) return
    const controller = new AbortController()
    const { signal } = controller
    fullPhoto(selected.id, signal).then(url => {
      if (!signal.aborted) setLoaded(current => new Map(current).set(selected.id, url))
    }).catch(() => { if (!signal.aborted) setFailed(selected.id) })
    return () => controller.abort()
  }, [selected.id, source])

  return <dialog ref={modal} className="media-viewer" aria-label={title}
    onCancel={event => { event.stopPropagation(); event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft') move(-1)
      if (event.key === 'ArrowRight') move(1)
    }}>
    <div>
      <header><strong>{title}</strong><IconButton label="Închide fotografia" onClick={close}><X /></IconButton></header>
      <img src={source ?? jpeg(selected.thumb)} alt={title} aria-busy={!source && failed !== selected.id} />
      {failed === selected.id && !source && <p role="status">Este disponibilă doar miniatura.</p>}
      {images.length > 1 && <footer>
        <IconButton label="Fotografia anterioară" onClick={() => move(-1)}><ChevronLeft /></IconButton>
        <span aria-live="polite">{index + 1} din {images.length}</span>
        <IconButton label="Fotografia următoare" onClick={() => move(1)}><ChevronRight /></IconButton>
      </footer>}
    </div>
  </dialog>
}

type CoverProps = { id: string, name: string, className: string, children?: ReactNode }

export function Cover({ id, name, className, children }: CoverProps) {
  const image = useContext(Covers).get(id)
  const [open, setOpen] = useState(false)
  if (!image) return null
  return <>
    <button type="button" className={className + ' media-cover'} onClick={() => setOpen(true)}
      aria-label={'Mărește fotografia · ' + name}>
      <img src={jpeg(image.thumb)} alt="" loading="lazy" />
      {children}
    </button>
    {open && <PhotoViewer images={[image]} initial={0} title={name} close={() => setOpen(false)} />}
  </>
}

export function useCover(id: string) {
  return useContext(Covers).get(id)
}

export function PointGallery({ pointId, slug }: { pointId: string, slug: string }) {
  const [images, setImages] = useState<Thumbnail[]>([])
  const [index, setIndex] = useState<number>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setImages([])
    setIndex(undefined)
    gallery(pointId, slug, signal).then(rows => {
      if (!signal.aborted) setImages(rows)
    }).catch(() => { /* An image failure must not block a reservation. */ })
    return () => controller.abort()
  }, [pointId, slug])
  if (!images.length) return null
  return <div className="media-strip" aria-label="Fotografii">
    {images.map((image, i) => <button key={image.id} type="button" onClick={() => setIndex(i)}
      aria-label={'Deschide fotografia ' + (i + 1) + ' din ' + images.length}>
      <img src={jpeg(image.thumb)} alt="" />
    </button>)}
    {index !== undefined && <PhotoViewer images={images} initial={index} title="Fotografii" close={() => setIndex(undefined)} />}
  </div>
}
