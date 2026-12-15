# POS-17 · Factură din nota de plată

Casierul generează o factură din consumația selectată și verifică datele cumpărătorului.

**Actor** — Casier

**Stare** — Propus

## Scenariu simulat

Pentru nota N-84, casierul selectează firma fictivă Atelier Demo și verifică previzualizarea de 64 lei.

## Criterii de acceptare

- [ ] Factura de test păstrează legătura cu N-84, produsele și totalul. Încasările turei rămân neschimbate.
- [ ] Dacă nota are deja o factură, aplicația deschide documentul existent și previne emiterea dublă.

## Reper

[inSmart](https://insmart.ro/product/e-factura) prezintă facturarea, transmiterea prin SPV și corecțiile.

[Înapoi la încasări și contabilitate](README.md)
