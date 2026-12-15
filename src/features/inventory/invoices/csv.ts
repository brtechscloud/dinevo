import type { SourceInvoice } from './parser'

export const csvHeader = 'furnizor;numar;data;ingredient;unitate;cantitate;pret_unitar'

// Quoted supplier and item names can contain commas, line breaks and "".
function records(text: string) {
  const first = text.split(/\r?\n/, 1)[0]
  const separator = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let closed = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === separator || c === '\n' || c === '\r') {
      row.push(cell.trim())
      if (row.length > 100) throw new Error('Fișierul CSV are prea multe coloane.')
      closed = false
      cell = ''
      if (c !== separator) {
        if (row.some(Boolean)) rows.push(row)
        if (rows.length > 101) throw new Error('O factură poate avea cel mult 100 de linii.')
        row = []
      }
    } else if (c === '"' && !cell && !closed) {
      quoted = true
    } else if (c === '"' || (closed && c.trim())) {
      throw new Error('Verifică ghilimelele din CSV, la rândul ' + (rows.length + 1) + '.')
    } else cell += c
  }
  if (quoted) throw new Error('Închide ghilimelele din ultimul câmp al fișierului CSV.')
  return rows
}

export function parseCsv(text: string): SourceInvoice {
  const [header, ...rows] = records(text.trim())
  if (!rows.length) throw new Error('Lipsesc liniile facturii. Verifică modelul CSV.')
  const columns = header.map(name => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, '_'))
  function column(...aliases: string[]) {
    const index = columns.findIndex(key => aliases.includes(key))
    if (index < 0) throw new Error('Lipsește coloana „' + aliases[0] + '” din CSV.')
    return index
  }
  const supplier = column('furnizor')
  const number = column('numar', 'numar_factura', 'nr_factura')
  const date = column('data', 'data_factura', 'data_emiterii')
  const name = column('ingredient', 'denumire', 'produs')
  const unit = column('unitate', 'um', 'unitate_de_masura')
  const quantity = column('cantitate')
  const price = column('pret_unitar', 'cost_unitar', 'pret', 'pret_unitar_lei')
  const currency = columns.indexOf('moneda')
  for (const [i, row] of rows.entries()) {
    if (row.length !== header.length) throw new Error('Verifică separatorii de la rândul ' + (i + 2) + ' din CSV.')
    if (row[currency] && row[currency].toUpperCase() !== 'RON') throw new Error('Sunt acceptate doar facturi în lei.')
  }
  function unique(index: number) {
    const values = new Set(rows.map(row => row[index]).filter(Boolean))
    if (values.size > 1) throw new Error('Încarcă fiecare factură într-un fișier separat.')
    return [...values][0] ?? ''
  }
  return {
    supplier: unique(supplier), number: unique(number),
    issued_on: unique(date).replace(/^(\d\d)[./](\d\d)[./](\d{4})$/, '$3-$2-$1'),
    lines: rows.map(row => ({ name: row[name], unit: row[unit], quantity: row[quantity], price: row[price] })),
  }
}
