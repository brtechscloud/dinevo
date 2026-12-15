import { useRef } from 'react'
import { newId } from '../../shared/id'

// Keep a retry after a lost response tied to the exact same receipt or count.
export function useRequestId() {
  const previous = useRef<{ payload: string, id: string } | null>(null)
  return (input: unknown) => {
    const payload = JSON.stringify(input)
    if (!previous.current || previous.current.payload !== payload) previous.current = { payload, id: newId() }
    return previous.current.id
  }
}
