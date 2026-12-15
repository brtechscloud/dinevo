import type { SourceInvoice } from './parser'

// Resolve immediate children by local name. UBL namespace prefixes vary,
// and IDs are repeated throughout the supplier, tax and item subtrees.
function field(node: Element | undefined, ...path: string[]): Element | undefined {
  for (const key of path) {
    if (!node) return
    node = Array.from(node.children).find(child => child.localName === key)
  }
  return node
}

function value(node: Element | undefined, ...path: string[]) {
  return field(node, ...path)?.textContent?.trim() ?? ''
}

export function parseUbl(text: string): SourceInvoice {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('Încarcă XML-ul UBL fără definiții de entități.')
  const xml = new DOMParser().parseFromString(text, 'application/xml')
  const root = xml.documentElement
  if (root.localName !== 'Invoice' || xml.querySelector('parsererror')) {
    throw new Error('Încarcă o factură XML UBL de tip Invoice, extrasă din arhiva e-Factura.')
  }
  const party = field(root, 'AccountingSupplierParty', 'Party')
  const currency = value(root, 'DocumentCurrencyCode')
  const rows = Array.from(root.children).filter(child => child.localName === 'InvoiceLine')
  if (!rows.length || rows.length > 100) throw new Error('Factura trebuie să conțină între 1 și 100 de linii.')
  return {
    number: value(root, 'ID'),
    issued_on: value(root, 'IssueDate'),
    supplier: value(party, 'PartyLegalEntity', 'RegistrationName') || value(party, 'PartyName', 'Name'),
    lines: rows.map(line => {
      const quantity = field(line, 'InvoicedQuantity')
      const amount = field(line, 'LineExtensionAmount')
      const price = field(line, 'Price', 'PriceAmount')
      const base = field(line, 'Price', 'BaseQuantity')
      const denomination = (amount ?? price)?.getAttribute('currencyID') || currency
      if ((currency && currency !== 'RON') || denomination !== 'RON') {
        throw new Error('Factura și valorile liniilor trebuie să fie în RON.')
      }
      return {
        name: value(line, 'Item', 'Name') || value(line, 'Item', 'Description'),
        unit: quantity?.getAttribute('unitCode') ?? '',
        quantity: value(quantity),
        net: value(amount),
        price: value(price),
        base: value(base),
        baseUnit: base?.getAttribute('unitCode') ?? '',
      }
    }),
  }
}
