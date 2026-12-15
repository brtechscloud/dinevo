import { ChevronDown, ChevronUp, Check, Plus, Trash2 } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import type { catalogFor } from './api'

export type EditorActions = {
  api: ReturnType<typeof catalogFor>
  run: (operation: () => Promise<void>, message: string) => void
  confirmRemoval: (item: { id: string, name: string }) => void
  setError: (message: string) => void
  busy: boolean
  error: string
}

export function Save({ actions, disabled, create }: {
  actions: EditorActions
  disabled?: boolean
  create?: string
}) {
  return <>
    {actions.error && <p className="error" role="alert">{actions.error}</p>}
    <button className="primary" type="submit" disabled={disabled}>
      {create ? <Plus/> : <Check/>}
      {actions.busy ? 'Se salvează…' : create ?? 'Salvează modificările'}
    </button>
  </>
}

export function Remove({ label, onClick }: { label: string, onClick: () => void }) {
  return <button type="button" className="catalog-remove" onClick={onClick}>
    <Trash2/>{label}
  </button>
}

export function OrderControls({ name, index, length, move, disabled }: {
  name: string
  index: number
  length: number
  move: (direction: 1 | -1) => void
  disabled?: boolean
}) {
  if (length < 2) return null
  return <div className="catalog-order" role="group" aria-label="Ordine">
    <IconButton label={'Mută mai sus ' + name}
      disabled={disabled || index <= 0} onClick={() => move(-1)}><ChevronUp/></IconButton>
    <IconButton label={'Mută mai jos ' + name}
      disabled={disabled || index < 0 || index >= length - 1} onClick={() => move(1)}><ChevronDown/></IconButton>
  </div>
}
