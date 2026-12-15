import { ArrowLeft, ArrowRight } from 'lucide-react'

type StateProps = { error?: string, retry: () => void, loading: boolean }

export function ReadState({ error, retry, loading }: StateProps) {
  if (error) return <div className="dv-tools" role="alert">
    <span className="error">{error}</span>
    <button className="text-button" type="button" onClick={retry}>Reîncearcă</button>
  </div>
  return loading ? <p role="status">Se încarcă…</p> : null
}

type PagerProps = { page: number, size: number, total: number, change: (page: number) => void }

export function Pager({ page, size, total, change }: PagerProps) {
  if (!page && total <= size) return null
  return <div className="dv-tools">
    <button type="button" className="dv-secondary" disabled={!page}
      onClick={() => change(page - 1)}><ArrowLeft/>Înapoi</button>
    <span>Pagina {page + 1}</span>
    <button type="button" className="dv-secondary" disabled={(page + 1) * size >= total}
      onClick={() => change(page + 1)}>Înainte<ArrowRight/></button>
  </div>
}
