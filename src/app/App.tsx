import { lazy, Suspense } from 'react'
import { Problem, Waiting } from '../shared/ui/Feedback'
import { passwordLink } from '../shared/api/supabase'
import { MenuPage } from './MenuPage'

const Account = lazy(() => import('../features/auth'))
const ResetPassword = lazy(() => import('../features/auth').then(auth => ({ default: auth.ResetPassword })))
const Locations = lazy(() => import('../features/locations'))
const ServicePage = lazy(() => import('./ServicePage'))

export function App() {
  const path = location.pathname.replace(/\/+$/, '')
  const params = new URLSearchParams(location.search)
  if (passwordLink && import.meta.env.MODE !== 'phone') {
    return <Suspense fallback={<Waiting />}><ResetPassword /></Suspense>
  }
  const route = /^\/(admin|servire)(?:\/([a-z0-9-]+))?$/.exec(path)
  if (route?.[1] === 'servire' && import.meta.env.MODE !== 'phone') {
    return <Suspense fallback={<Waiting />}>
      <ServicePage slug={route[2]} returnTo={params.get('returnTo') ?? undefined} />
    </Suspense>
  }
  if (route?.[1] === 'admin' && import.meta.env.MODE !== 'phone') {
    return <Suspense fallback={<Waiting />}>
      <Account existingOnly={!!route[2]}>{(initial, logout) => <Locations key={initial} slug={route[2]} logout={logout}>
        {(slug, owner) => <MenuPage key={slug} slug={slug} onLogout={logout} canRenameVenue={owner} />}
      </Locations>}</Account>
    </Suspense>
  }
  const match = /^\/m\/([a-z0-9-]+)$/.exec(path)
  if (path === '' || match) {
    const point = match && params.get('point')
    return <MenuPage slug={match?.[1] ?? 'miez'} pointId={point || undefined} />
  }
  return <Problem message="Pagina nu există." />
}
