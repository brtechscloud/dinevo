import { Coffee, Croissant, Grid2X2, GlassWater, Search, X, Utensils } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import type { Category } from './model'

const symbols = new Map([['Cafea', Coffee], ['Patiserie', Croissant], ['Băuturi reci', GlassWater]])

export function MenuSearch({ value, change }: {value: string, change: (text: string) => void}) {
  return <div className="search">
    <Search />
    <input type="search" aria-label="Caută în meniu" placeholder="Caută în meniu"
      value={value} onChange={event => change(event.target.value)} />
    {value && <IconButton label="Șterge căutarea" onClick={() => change('')}><X /></IconButton>}
  </div>
}

type FilterProps = {
  categories: Category[]
  selected?: string
  select: (id?: string) => void
}

export function CategoryFilter({ categories, selected, select }: FilterProps) {
  const allLabel = categories.some(item => item.name.toLowerCase() === 'toate') ? 'Toate produsele' : 'Toate'
  return <nav className="filters" aria-label="Categorii">
    <button aria-pressed={!selected} onClick={() => select()}><Grid2X2 />{allLabel}</button>
    {categories.map(({ id, name }) => {
      const Icon = symbols.get(name) || Utensils
      return <button key={id} aria-pressed={id === selected} onClick={() => select(id)}><Icon />{name}</button>
    })}
  </nav>
}
