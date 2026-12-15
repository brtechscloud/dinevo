import { lei, type SubmittedItem } from '../orders/model'

type Line = Pick<SubmittedItem, 'name' | 'quantity' | 'unit_bani' | 'modifiers' | 'note'>

export function OrderLine({ item }: {item: Line}) {
  return <>
    <div className="order-row">
      <strong>{item.quantity} × {item.name}</strong>
      <strong>{lei(item.quantity * item.unit_bani)}</strong>
    </div>
    {item.quantity > 1 && <p>{lei(item.unit_bani)} / buc.</p>}
    {item.modifiers.map(option => <p key={option.id}>
      {option.name}{option.price_bani > 0 && ' (+' + lei(option.price_bani) + ' / buc.)'}
    </p>)}
    {item.note && <p>{item.note}</p>}
  </>
}
