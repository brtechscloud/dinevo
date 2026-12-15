import { Minus, Plus, Trash2 } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'

type Props = {
  name: string, quantity: number, busy: boolean, removable?: boolean,
  change: (quantity: number) => void
}

export function Quantity({ name, quantity, busy, removable, change }: Props) {
  const remove = removable && quantity === 1
  return <div className="order-quantity" role="group" aria-label={'Cantitate ' + name}>
    <IconButton label={(remove ? 'Șterge ' : 'Scade cantitatea pentru ') + name}
      disabled={busy || (!removable && quantity <= 1)} onClick={() => change(quantity - 1)}>
      {remove ? <Trash2/> : <Minus/>}
    </IconButton>
    <output>{quantity}</output>
    <IconButton label={'Crește cantitatea pentru ' + name} disabled={busy || quantity >= 99}
      onClick={() => change(quantity + 1)}><Plus/></IconButton>
  </div>
}
