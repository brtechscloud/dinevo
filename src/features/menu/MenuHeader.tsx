import { ExternalLink, LogOut, QrCode, Store } from 'lucide-react'
import { Brand } from '../../shared/ui/Brand'
import { IconButton } from '../../shared/ui/IconButton'
import type { Menu } from './model'

type Props = {menu: Menu, onQR: () => void, onLogout?: () => void, canManageLocations?: boolean}

export function MenuHeader({ menu, onQR, onLogout, canManageLocations }: Props) {
  return <header>
    <div className="wrap header-inner">
      <Brand name={menu.name} miez={menu.slug === 'miez'} />
      <nav className="actions" aria-label="Acțiuni meniu">
        {onLogout && canManageLocations && <a className="back" href="/admin"><Store />Locații</a>}
        {(onLogout || menu.slug === 'miez') && import.meta.env.MODE !== 'phone' &&
          <a className="back" href={onLogout ? '/servire/' + menu.slug : '/servire'}>Servire</a>}
        <button className="qr-button" onClick={onQR} aria-label="Cod QR"><QrCode /><span>Cod QR</span></button>
        {menu.slug === 'miez' && import.meta.env.MODE !== 'phone' &&
          <a className="admin-link" href="/admin"><Store />Administrare</a>}
        {onLogout && <>
          <a className="admin-link" href={'/m/' + menu.slug} target="_blank" rel="noopener">Vezi meniul <ExternalLink /></a>
          <IconButton label="Ieși din cont" onClick={onLogout}><LogOut /></IconButton>
        </>}
      </nav>
    </div>
  </header>
}
