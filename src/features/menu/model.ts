import type { fetchMenu } from './api'

export type Menu = Awaited<ReturnType<typeof fetchMenu>>
export type Category = Menu['categories'][number]
export type Product = Menu['products'][number]

export function asLei(bani: number) {
  return (bani / 100).toLocaleString('ro-RO', {
    minimumFractionDigits: bani % 100 ? 2 : 0,
    maximumFractionDigits: 2,
    useGrouping: false,
  })
}

export function asBani(value: string) {
  const parts = /^(\d{1,4})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!parts) return 0
  return Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'))
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

export function filterProducts(products: Product[], categoryId: string | undefined, query: string) {
  const term = normalize(query)
  return products.filter(item =>
    (!categoryId || item.category_id === categoryId) &&
    (!term || normalize(`${item.name} ${item.description}`).includes(term)))
}
