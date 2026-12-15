import type { ReactNode } from 'react'
import { Problem, Waiting } from '../../shared/ui/Feedback'
import { AuthForm } from './AuthForm'
import { useOwner, useOwnerMenu } from './useAccount'
import './auth.css'

type Props = { children: (slug: string, logout: () => void) => ReactNode }

function OwnerMenu({ initialName, children }: Props & { initialName: string }) {
  const { slug, error, logout, setSlug } = useOwnerMenu(initialName)
  if (error) return <Problem message={error}/>
  if (slug === undefined) return <Waiting/>
  if (!slug) return <AuthForm setup={{ initialName, created: setSlug, logout }}/>
  return children(slug, logout)
}

export default function Account({ children }: Props) {
  const owner = useOwner()
  if (owner === undefined) return <Waiting/>
  if (!owner) return <AuthForm/>
  return <OwnerMenu key={owner.id} initialName={owner.initialName}>{children}</OwnerMenu>
}
