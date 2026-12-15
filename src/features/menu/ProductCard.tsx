import { useState, type CSSProperties } from 'react'
import { Pencil, Utensils } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import { asLei, type Product } from './model'

function ProductPhoto({ item }: {item: Product}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const image = item.image_url
  const showImage = image && image !== failedUrl
  const pos = (item.sample_image ?? 1) - 1
  const style = { '--col': pos % 4, '--row': Math.floor(pos / 4) } as CSSProperties
  const kind = image ? (showImage ? 'photo--custom' : 'photo--empty') : item.sample_image ? '' : 'photo--empty'
  return <div className={`photo ${kind} ${item.available ? '' : 'unavailable'}`} style={style}>
    {showImage && <img src={image} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailedUrl(image)} />}
    {kind === 'photo--empty' && <Utensils aria-hidden="true" />}
    {!item.available && <span>Epuizat</span>}
  </div>
}

export function ProductCard({ item, onEdit, locked }: {item: Product, onEdit?: () => void, locked: boolean}) {
  return <article className="dish">
    <ProductPhoto item={item} />
    <div className="dish-info">
      <h2>{item.name}</h2>
      {item.description && <p>{item.description}</p>}
      <div className="numbers">
        <strong>{asLei(item.price_bani)} lei</strong>
        {item.portion && <span>{item.portion}</span>}
      </div>
    </div>
    {onEdit && <IconButton className="edit" aria-disabled={locked} label={'Editează ' + item.name} onClick={onEdit}><Pencil /></IconButton>}
  </article>
}
