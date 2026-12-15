import { asLei } from '../../menu/model'
import { decimal, type Ingredient, type IngredientIndex, type Invoice, type InvoiceLine } from '../model'
import { parseCsv } from './csv'
import { parseUbl, type XmlReader } from './ubl'

type SourceLine = {
  name: string
  quantity: string
  unit: string
  price: string
  net?: string
  base?: string
  baseUnit?: string
}

type Header = Omit<Invoice, 'lines'>
const bucharestDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' })
export type SourceInvoice = Header & { lines: SourceLine[] }
export type DraftLine = {
  index: number
  source: SourceLine
  ingredientId: string
  unit: Ingredient['unit'] | ''
  quantity: string
  price: string
}
export type Draft = Header & { lines: DraftLine[] }

function measure(code: string): { unit: DraftLine['unit'], scale: number } {
  switch (code.trim().toUpperCase()) {
    case 'KGM': case 'KG': return { unit: 'kg', scale: 1 }
    case 'GRM': case 'G': return { unit: 'kg', scale: 1000 }
    case 'LTR': case 'L': return { unit: 'l', scale: 1 }
    case 'MLT': case 'ML': return { unit: 'l', scale: 1000 }
    case 'H87': case 'C62': case 'PCE': case 'EA': case 'BUC': case 'BUC.': case 'BUCĂȚI':
      return { unit: 'buc', scale: 1 }
    default: return { unit: '', scale: 1 }
  }
}

function amount(text: string) {
  return /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN
}

function prepareLine(source: SourceLine, index: number, ingredients: Ingredient[]): DraftLine {
  const { unit, scale } = measure(source.unit)
  const count = amount(source.quantity) / scale
  const base = source.baseUnit ? measure(source.baseUnit) : { unit, scale }
  // UBL line extension is net of line discounts. Otherwise use the price
  // per BaseQuantity, which can differ from one inventory unit.
  const unitCost = source.net ? amount(source.net) / count :
    base.unit === unit ? amount(source.price) * base.scale / amount(source.base || '1') : NaN
  const match = ingredients.find(i => i.unit === unit && i.name.toLowerCase() === source.name.toLowerCase())
  const quantity = unit && count > 0 && Number.isFinite(count) ? String(+count.toFixed(12)).replace('.', ',') : ''
  const price = unit && Number.isFinite(unitCost) ? asLei(Math.round(unitCost * 100 + 1e-8)) : ''
  return { index, source, ingredientId: match?.id ?? '', unit, quantity, price }
}

export async function readInvoice(file: File, ingredients: IngredientIndex, reader?: XmlReader): Promise<Draft> {
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error('Alege un fișier de cel mult 2 MB, cu linii de factură.')
  if (!/\.(csv|xml)$/i.test(file.name)) throw new Error('Alege un fișier CSV sau XML UBL.')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch {
    throw new Error('Nu am putut citi fișierul. Verifică dacă este salvat în UTF-8.')
  }
  if (text.includes('\0')) throw new Error('Încarcă un fișier text în format UTF-8.')
  return prepareInvoice(/\.xml$/i.test(file.name) ? parseUbl(text, reader) : parseCsv(text), ingredients)
}

export function prepareInvoice(invoice: SourceInvoice, ingredients: IngredientIndex): Draft {
  const items = [...ingredients.values()]
  return { ...invoice, lines: invoice.lines.map((line, i) => prepareLine(line, i, items)) }
}

export function reviewInvoice(draft: Draft, ingredients: IngredientIndex): Invoice {
  const supplier = draft.supplier.trim()
  const number = draft.number.trim()
  const issued_on = draft.issued_on
  if (!supplier || supplier.length > 100) throw new Error('Introdu furnizorul în cel mult 100 de caractere.')
  if (!number || number.length > 60) throw new Error('Introdu numărul facturii în cel mult 60 de caractere.')
  const day = new Date(issued_on + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== issued_on) {
    throw new Error('Verifică data facturii.')
  }
  const today = bucharestDate.format(new Date())
  if (issued_on > today) throw new Error('Data emiterii nu poate fi în viitor.')
  if (!draft.lines.length) throw new Error('Păstrează cel puțin o linie pentru recepție.')
  const seen = new Set<string>()
  const lines = draft.lines.map((line): InvoiceLine => {
    const hint = 'Linia ' + (line.index + 1) + ' · '
    const item = ingredients.get(line.ingredientId)
    if (!item) throw new Error(hint + 'Alege ingredientul din gestiune.')
    if (item.unit !== line.unit) throw new Error(hint + 'Exprimă cantitatea și costul în ' + item.unit + '.')
    if (seen.has(item.id)) throw new Error(hint + 'Păstrează o singură linie pentru ' + item.name + ' și însumează cantitățile.')
    seen.add(item.id)
    try {
      const quantity = decimal(line.quantity)
      if (!quantity) throw new Error('Cantitatea trebuie să fie pozitivă.')
      return { ingredient_id: item.id, quantity, unit_bani: decimal(line.price, true), unit: item.unit }
    } catch (error) {
      throw new Error(hint + (error instanceof Error ? error.message : 'Verifică datele.'))
    }
  })
  return { supplier, number, issued_on, lines }
}
