import { useRef, useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'

function download(svg: SVGSVGElement, slug: string) {
  const xml = new XMLSerializer().serializeToString(svg)
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `meniu-${slug}.svg`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type Props = { name: string, slug: string, pointId?: string, close: () => void }

export function QRDialog({ name, slug, pointId, close }: Props) {
  const link = new URL('/m/' + slug, import.meta.env.VITE_MENU_ORIGIN || location.origin)
  if (pointId) link.searchParams.set('point', pointId)
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(link.href)
      setCopied(true)
    } catch {
      field.current?.select()
    }
  }

  return <Dialog close={close}>
    <h2 id="dialog-title">Codul QR</h2>
    <p>{name}</p>
    <QRCodeSVG id="menu-qr" ref={svg} value={link.href} level="M" marginSize={4}
      size={224} fgColor="#143d31" title="Cod QR pentru meniu" />
    <div className="copy-link">
      <input ref={field} readOnly aria-label="Adresa meniului" value={link.href} onFocus={e => e.currentTarget.select()} />
      <IconButton label="Copiază adresa" onClick={copy}>{copied ? <Check /> : <Copy />}</IconButton>
    </div>
    {copied && <span role="status">Adresa a fost copiată.</span>}
    <button className="primary" onClick={() => svg.current && download(svg.current, pointId ? slug + '-' + pointId : slug)}>
      <Download />Descarcă SVG
    </button>
  </Dialog>
}
