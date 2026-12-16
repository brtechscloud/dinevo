import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Problem, Waiting } from '../../shared/ui/Feedback'
import { AuthForm } from './AuthForm'
import { signOut } from './api'
import { useSession, useOwnerMenu } from './useAccount'
import { menuPath } from './paths'
import './auth.css'

export { useSession, signOut as logout }
export { ResetPassword } from './ResetPassword'

type Props = { children: (slug: string, logout: () => void) => ReactNode }

function OwnerMenu({ initialName, children }: Props & { initialName: string }) {
  const { slug, error, logout, setSlug } = useOwnerMenu(initialName)
  if (error) return <Problem message={error}/>
  if (slug === undefined) return <Waiting/>
  if (!slug) return <AuthForm setup={{ initialName, created: setSlug, logout }}/>
  return children(slug, logout)
}

export default function Account({ children, existingOnly = false }: Props & { existingOnly?: boolean }) {
  const owner = useSession()
  if (owner === undefined) return <Waiting/>
  if (!owner) return <AuthForm clientPath={existingOnly ? '/servire' : undefined}/>
  if (existingOnly) return children('', () => { void signOut().then(() => location.replace('/servire')) })
  return <OwnerMenu key={owner.id} initialName={owner.initialName}>{children}</OwnerMenu>
}

type SessionGateProps = { children: (logout: () => void) => ReactNode, returnTo?: string }

export function SessionGate({ children, returnTo }: SessionGateProps) {
  const session = useSession()
  const [failed, setFailed] = useState(false)
  const logout = useCallback(() => { signOut().catch(() => setFailed(true)) }, [])
  // Only public menu paths can override the default user flow, including for e-mail confirmation.
  const target = menuPath(returnTo) ?? '/servire'
  const redirect = !!session && target !== '/servire' && target !== location.pathname + location.search
  useEffect(() => {
    if (redirect) location.replace(target)
  }, [redirect, target])

  if (session === undefined || redirect) return <Waiting/>
  if (!session) return <AuthForm clientPath={target}/>
  if (failed) return <Problem message="Deconectarea a eșuat. Încearcă din nou."/>
  return <Fragment key={session.id}>{children(logout)}</Fragment>
}
