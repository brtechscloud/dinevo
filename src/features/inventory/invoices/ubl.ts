import type { SourceInvoice } from './parser'

const namespace = 'urn:oasis:names:specification:ubl:schema:xsd:'
const invoiceNamespace = namespace + 'Invoice-2'
const aggregate = namespace + 'CommonAggregateComponents-2'
const basic = namespace + 'CommonBasicComponents-2'
const groups = new Set(['AccountingSupplierParty', 'AccountingCustomerParty', 'Party', 'PartyTaxScheme',
  'PartyLegalEntity', 'PartyName', 'Price', 'Item', 'InvoiceLine'])

// UBL prefixes vary and IDs recur in tax, supplier and customer subtrees.
// Only consume direct children from the expected component namespace.
function children(node: Element | undefined, key: string) {
  const uri = groups.has(key) ? aggregate : basic
  return node ? Array.from(node.children).filter(child => child.localName === key && child.namespaceURI === uri) : []
}

function field(node: Element | undefined, ...path: string[]): Element | undefined {
  for (const key of path) {
    const matches = children(node, key)
    if (matches.length > 1) throw new Error('Factura conține câmpuri repetate. Verifică documentul original.')
    node = matches[0]
  }
  return node
}

function value(node: Element | undefined, ...path: string[]) {
  const data = field(node, ...path)
  if (data?.childElementCount) throw new Error('Factura conține un câmp XML nevalid.')
  return data?.textContent?.trim() ?? ''
}

export function xmlRoot(text: string) {
  if (/\0|<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('Încarcă XML-ul UBL în UTF-8, fără definiții de entități.')
  const xml = new DOMParser().parseFromString(text, 'application/xml')
  if (xml.querySelector('parsererror')) throw new Error('Fișierul XML este incomplet sau incorect.')
  return xml.documentElement
}

function cif(text: string) {
  const digits = text.trim().replace(/^RO\s*/i, '')
  return /^\d{2,10}$/.test(digits) ? digits : undefined
}

function partyCif(party: Element | undefined) {
  const identities = [...children(party, 'PartyTaxScheme'), ...children(party, 'PartyLegalEntity')]
  const values = new Set(identities.map(group => cif(value(group, 'CompanyID'))).filter(Boolean))
  if (values.size === 1) return [...values][0]
}

function validAmount(text: string) {
  return /^\d+(\.\d+)?$/.test(text) && Number.isFinite(Number(text))
}

function invoiceLine(line: Element, index: number) {
  const quantity = field(line, 'InvoicedQuantity')
  const amount = field(line, 'LineExtensionAmount')
  const price = field(line, 'Price', 'PriceAmount')
  const base = field(line, 'Price', 'BaseQuantity')
  const count = value(quantity)
  const net = value(amount)
  const unitPrice = value(price)
  const baseCount = value(base)
  const hint = 'Linia ' + (index + 1) + ' · '
  if (!validAmount(count) || Number(count) <= 0 ||
      (base && (!validAmount(baseCount) || Number(baseCount) <= 0))) {
    throw new Error(hint + 'Cantitatea și baza prețului trebuie să fie pozitive.')
  }
  if ((!amount && !price) || (amount && !validAmount(net)) || (price && !validAmount(unitPrice))) {
    throw new Error(hint + 'Prețul sau valoarea netă lipsește ori este nevalidă.')
  }
  if ([amount, price].some(element => element?.hasAttribute('currencyID') && element.getAttribute('currencyID') !== 'RON')) {
    throw new Error(hint + 'Prețurile și valorile nete trebuie să fie în RON.')
  }
  return {
    name: value(line, 'Item', 'Name') || value(line, 'Item', 'Description'),
    unit: quantity?.getAttribute('unitCode') ?? '',
    quantity: count,
    net,
    price: unitPrice,
    base: baseCount,
    baseUnit: base?.getAttribute('unitCode') ?? '',
  }
}

export function parseUbl(input: string | Element, expectedCif?: string): SourceInvoice {
  const root = typeof input === 'string' ? xmlRoot(input) : input
  const code = field(root, 'InvoiceTypeCode')
  if (root.localName === 'CreditNote' || (code && value(code) !== '380')) {
    throw new Error('Recepția acceptă numai facturi obișnuite de tip 380.')
  }
  if (root.localName !== 'Invoice' || root.namespaceURI !== invoiceNamespace) {
    throw new Error('Încarcă o factură UBL Invoice 2 în format XML.')
  }
  if (value(root, 'DocumentCurrencyCode') !== 'RON') throw new Error('Sunt acceptate doar facturi în RON.')
  const supplierParty = field(root, 'AccountingSupplierParty', 'Party')
  const buyerCif = partyCif(field(root, 'AccountingCustomerParty', 'Party'))
  const supplierCif = partyCif(supplierParty)
  const supplier = value(supplierParty, 'PartyLegalEntity', 'RegistrationName') || value(supplierParty, 'PartyName', 'Name')
  const number = value(root, 'ID')
  const issued_on = value(root, 'IssueDate')
  if (expectedCif !== undefined) {
    if (!buyerCif) throw new Error('Nu am identificat un singur CIF al cumpărătorului în factură.')
    if (buyerCif !== cif(expectedCif)) throw new Error('CIF-ul cumpărătorului nu corespunde firmei selectate.')
    if (!supplier || !number || !issued_on) throw new Error('Factura SPV trebuie să conțină furnizorul, numărul și data emiterii.')
  }
  const rows = children(root, 'InvoiceLine')
  if (!rows.length || rows.length > 100) throw new Error('Factura trebuie să conțină între 1 și 100 de linii.')
  return { number, issued_on, supplier, buyerCif, supplierCif, lines: rows.map(invoiceLine) }
}
