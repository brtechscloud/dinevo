export function menuPath(path?: string) {
  return path && /^\/m\/[a-z0-9-]+(?:\?point=[A-Za-z0-9_-]+)?$/.test(path) ? path : null
}

export function recoveryPaths() {
  const point = new URLSearchParams(location.search).get('point')
  const menu = menuPath(location.pathname + (point ? '?point=' + point : ''))
  if (menu) return { redirectTo: menu, login: '/servire?returnTo=' + encodeURIComponent(menu) }
  if (location.pathname === '/admin') return { redirectTo: '/admin', login: '/admin?login' }
  return { redirectTo: '/servire', login: '/servire' }
}
