import { date, lei, type Data } from './model'

export function PriceHistory({ data }: { data: Data }) {
  const prices = (id: string) => data.prices.filter((p) => p.ingredient_id === id)
  return (
    <details>
      <summary>Istoric prețuri</summary>
      {!data.costs && <p>Prețurile necesită acces la costuri.</p>}
      {data.costs &&
        data.ingredients.map((i) => {
          const history = prices(i.id)
          const vendors = [
            ...new Set([
              ...history.map((p) => p.supplier),
              ...data.suppliers
                .filter((s) => s.active && s.ingredients.includes(i.id))
                .map((s) => s.name),
            ]),
          ]
          return vendors.length ? (
            <div key={i.id}>
              <strong>
                {i.name} · {i.unit}
              </strong>
              {vendors.map((vendor) => {
                const entries = history.filter((p) => p.supplier === vendor)
                const current = entries[0],
                  previous = entries[1]
                if (!current) return <p key={vendor}>{vendor} · Preț necunoscut</p>
                return (
                  <p key={vendor}>
                    {vendor} · {lei(current.unit_bani)} lei/{i.unit} · {date(current.recorded_at)}
                    {previous && current.unit_bani > previous.unit_bani
                      ? ' · Creștere de ' + lei(current.unit_bani - previous.unit_bani) + ' lei'
                      : ''}
                    <small>
                      {entries
                        .slice(0, 5)
                        .map(
                          (p) =>
                            date(p.recorded_at) + ' · ' + lei(p.unit_bani) + ' lei · ' + p.reason,
                        )
                        .join(' | ')}
                    </small>
                  </p>
                )
              })}
            </div>
          ) : null
        })}
    </details>
  )
}
