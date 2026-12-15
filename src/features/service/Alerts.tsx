import { useEffect, useRef, useState } from 'react'
import { BellRing } from 'lucide-react'
import type { Board } from '../../shared/workspace'

function changes(board: Board) {
  return [
    ...Array.from({ length: board.pending_orders }, (_, index) => ({
      id: 'order-' + index, text: 'Comandă de confirmat', href: '#comenzi',
    })),
    ...board.requests.filter(item => item.status === 'pending').map(item => ({
      id: item.id, text: item.label + ' solicită servire', href: '#cereri',
    })),
    ...board.tickets.map(item => ({
      id: item.id + item.status, href: '#bucatarie',
      text: item.label + (item.status === 'ready' ? ' · Produs gata de servit' : ' · Comandă nouă'),
    })),
  ]
}

export function Alerts({ board }: { board: Board }) {
  const previous = useRef<Set<string>>(undefined)
  const [alert, setAlert] = useState<ReturnType<typeof changes>[number]>()
  useEffect(() => {
    const items = changes(board)
    const last = previous.current
    const added = last && items.find(item => !last.has(item.id))
    previous.current = new Set(items.map(item => item.id))
    setAlert(current => added ?? (current && previous.current?.has(current.id) ? current : undefined))
  }, [board])
  useEffect(() => {
    if (!alert) return
    const timer = window.setTimeout(() => setAlert(undefined), 6500)
    return () => window.clearTimeout(timer)
  }, [alert])

  return <div role="status" aria-live="polite">
    {alert && <a className="notice" href={alert.href} onClick={() => setAlert(undefined)}>
      <BellRing aria-hidden />{alert.text}
    </a>}
  </div>
}
