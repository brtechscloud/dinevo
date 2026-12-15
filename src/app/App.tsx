import { lazy, Suspense } from 'react'
import { Problem, Waiting } from '../shared/ui/Feedback'
import { MenuPage } from './MenuPage'

const Account = lazy(() => import('../features/auth'))
const ServicePage = lazy(() => import('./ServicePage'))

export function App() {
  const path = location.pathname.replace(/\/+$/, '')
  const params = new URLSearchParams(location.search)
  if (path === '/servire' && import.meta.env.MODE !== 'phone') {
    return <Suspense fallback={<Waiting />}>
      <ServicePage returnTo={params.get('returnTo') ?? undefined} />
    </Suspense>
  }
  if (path === '/admin' && import.meta.env.MODE !== 'phone') {
    return <Suspense fallback={<Waiting />}>
      <Account>{(slug, logout) => <MenuPage key={slug} slug={slug} onLogout={logout} />}</Account>
    </Suspense>
  }
  const match = /^\/m\/([a-z0-9-]+)$/.exec(path)
  if (path === '' || match) {
    const point = match && params.get('point')
    return <MenuPage slug={match?.[1] ?? 'miez'} pointId={point || undefined} />
  }
  return <Problem message="Pagina nu există." />
}
