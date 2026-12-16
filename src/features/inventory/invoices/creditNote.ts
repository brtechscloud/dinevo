import { xmlRoot } from './ubl'

const ns = 'urn:oasis:names:specification:ubl:schema:xsd:'
const aggregate = ns + 'CommonAggregateComponents-2'
const basic = ns + 'CommonBasicComponents-2'
const groups = new Set(['AccountingSupplierParty', 'AccountingCustomerParty', 'Party', 'PartyTaxScheme', 'PartyLegalEntity',
  'PartyName', 'BillingReference', 'InvoiceDocumentReference', 'CreditNoteLine', 'Item', 'LegalMonetaryTotal'])

function children(parent: Element | undefined, key: string) {
  return parent ? Array.from(parent.children).filter(el => el.localName === key && el.namespaceURI === (groups.has(key) ? aggregate : basic)) : []
}
function field(parent: Element | undefined, ...path: string[]): Element | undefined {
  for (const key of path) {
    const matches = children(parent, key)
    if (matches.length > 1) throw new Error('Documentul conține câmpuri repetate.')
    parent = matches[0]
  }
  return parent
}
function value(parent: Element | undefined, ...path: string[]) {
  const node = field(parent, ...path)
  if (node?.childElementCount) throw new Error('Document XML nevalid.')
  return node?.textContent?.trim() ?? ''
}
function cents(text: string) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) throw new Error('Valoarea netă trebuie exprimată în lei, cu cel mult două zecimale.')
  return Math.round(Number(text) * 100)
}
function cif(party: Element | undefined) {
  const ids = new Set([...children(party, 'PartyTaxScheme'), ...children(party, 'PartyLegalEntity')]
    .map(node => value(node, 'CompanyID').replace(/^RO\s*/i, '')).filter(Boolean))
  if (ids.size > 1) throw new Error('CIF-ul furnizorului este ambiguu.')
  return [...ids][0] ?? ''
}
function quantity(node: Element | undefined) {
  const text = value(node)
  if (!/^\d{1,6}(?:\.\d{1,6})?$/.test(text)) throw new Error('Cantitate storno nevalidă.')
  const code = node?.getAttribute('unitCode')?.toUpperCase()
  const measures: Record<string, [string, number]> = {
    KG: ['kg', 1], KGM: ['kg', 1], G: ['kg', 1000], GRM: ['kg', 1000],
    L: ['l', 1], LTR: ['l', 1], ML: ['l', 1000], MLT: ['l', 1000],
    H87: ['buc', 1], C62: ['buc', 1], PCE: ['buc', 1], EA: ['buc', 1], BUC: ['buc', 1],
  }
  const measure = code && measures[code]
  if (!measure) throw new Error('Unitate storno neacceptată.')
  const amount = Number(text) / measure[1]
  if (!amount || Math.abs(amount * 1000 - Math.round(amount * 1000)) > 1e-7) throw new Error('Cantitatea depășește trei zecimale în unitatea de stoc.')
  return { unit: measure[0], quantity: Math.round(amount * 1000) / 1000 }
}

export async function readCreditNote(file: File) {
  let roots: Element[]
  if (/\.zip$/i.test(file.name)) {
    const { documents } = await import('./archive')
    roots = (await documents(file)).map(xmlRoot).filter(root => root.localName === 'CreditNote')
  } else {
    if (!/\.xml$/i.test(file.name) || !file.size || file.size > 2 * 1024 * 1024) throw new Error('Alege un XML sau ZIP de cel mult 2 MB, respectiv 10 MB.')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    roots = [xmlRoot(text)]
  }
  if (roots.length !== 1 || roots[0].localName !== 'CreditNote' || roots[0].namespaceURI !== ns + 'CreditNote-2') {
    throw new Error('Documentul trebuie să conțină o singură notă de credit UBL.')
  }
  const root = roots[0]
  const code = value(root, 'CreditNoteTypeCode')
  if ((code && code !== '381') || value(root, 'DocumentCurrencyCode') !== 'RON') throw new Error('Sunt acceptate note de credit 381 în RON.')
  const supplier = field(root, 'AccountingSupplierParty', 'Party')
  const reference = value(root, 'ID')
  const invoice = value(root, 'BillingReference', 'InvoiceDocumentReference', 'ID')
  const amount = cents(value(root, 'LegalMonetaryTotal', 'LineExtensionAmount'))
  const rows = children(root, 'CreditNoteLine')
  if (!reference || reference.length > 100 || !invoice || !rows.length || rows.length > 100) throw new Error('Lipsesc referința, factura inițială sau liniile storno.')
  const lines = rows.map(row => ({
    name: value(row, 'Item', 'Name'), ...quantity(field(row, 'CreditedQuantity')),
    net: cents(value(row, 'LineExtensionAmount')),
  }))
  if (lines.reduce((sum, line) => sum + line.net, 0) !== amount) throw new Error('Totalul net diferă de suma liniilor storno.')
  return {
    reference, invoice, amount, lines, supplierCif: cif(supplier),
    supplier: value(supplier, 'PartyLegalEntity', 'RegistrationName') || value(supplier, 'PartyName', 'Name'),
  }
}
