import { asLei, type Menu, type Product } from '../menu/model'

function productDetails(product: Product) {
  return {
    Nume: product.name,
    Preț: asLei(product.price_bani) + ' lei',
    'Disponibilitate manuală': product.manual_available ? 'Activată' : 'Dezactivată',
    'Control prin stoc': product.auto_stock ? 'Activat' : 'Dezactivat',
    Categorie: product.category,
    Cantitate: product.portion || 'fără cantitate',
    Descriere: product.description || 'fără descriere',
    Fotografie: product.image_url ?? (product.sample_image ? 'din exemplu' : 'fără fotografie'),
  }
}

export function changesSince(previous: Menu, latest: Menu, selected?: Product) {
  const changes: string[] = []
  if (previous.name !== latest.name) changes.push('Numele localului este acum „' + latest.name + '”.')
  if (selected) {
    const current = latest.products.find(item => item.id === selected.id)
    if (!current) return ['Produsul a fost șters. Poți copia textul din formular înainte de a închide.']
    const before = productDetails(selected)
    const after = productDetails(current)
    for (const key of Object.keys(after) as Array<keyof typeof after>) {
      if (before[key] !== after[key]) changes.push(key + ' · ' + after[key])
    }
  }
  for (const old of previous.categories) {
    const current = latest.categories.find(item => item.id === old.id)
    if (!current) changes.push('Categorie ștearsă · ' + old.name)
    else if (old.name !== current.name) changes.push('Categoria „' + old.name + '” se numește acum „' + current.name + '”.')
  }
  for (const category of latest.categories) {
    if (!previous.categories.some(item => item.id === category.id)) changes.push('Categorie nouă · ' + category.name)
  }
  if (!selected) {
    const ids = new Set(previous.products.map(item => item.id))
    for (const item of latest.products) {
      if (!ids.has(item.id)) changes.push('Produs nou · ' + item.name)
    }
  }
  return changes
}
