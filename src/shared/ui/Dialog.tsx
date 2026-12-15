import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'

export function Dialog({ children, close }: {children: ReactNode, close: () => void}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Close while the element is still mounted so the browser restores focus.
  useLayoutEffect(() => {
    const element = ref.current!
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="dialog-content">
      <IconButton className="close" label="Închide" onClick={close}><X /></IconButton>
      {children}
    </div>
  </dialog>
}
