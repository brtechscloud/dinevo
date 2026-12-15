import { lazy, Suspense } from 'react'
import { Problem, Waiting } from '../shared/ui/Feedback'
import { MenuPage } from './MenuPage'

const Account = lazy(() => import('../features/auth'))

export function App() {
  const path = location.pathname.replace(/\/+$/, '')
  if (path === '/admin' && import.meta.env.MODE !== 'phone') {
    return <Suspense fallback={<Waiting />}>
      <Account>{(slug, logout) => <MenuPage key={slug} slug={slug} onLogout={logout} />}</Account>
    </Suspense>
  }
  const match = /^\/m\/([a-z0-9-]+)$/.exec(path)
  if (path === '' || match) return <MenuPage slug={match?.[1] ?? 'miez'} />
  return <Problem message="Pagina nu există." />
}
