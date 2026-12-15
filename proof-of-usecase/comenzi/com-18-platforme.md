# COM-18 · Integrarea platformelor de livrare

Restaurantul centralizează comenzile primite prin platformele de livrare în aceeași coadă de producție.

**Actor** — Operator de comenzi

**Stare** — Propus

## Scenariu

Un simulator de platformă externă transmite comanda EXT-72 către Miez, cu două paste și un supliment.

## Criterii de acceptare

- Operatorul vede canalul, referința externă, preparatele și suplimentul mapat corect.
- Retransmiterea aceleiași comenzi prin același canal nu creează un al doilea tichet.
- Un produs extern necunoscut oprește trimiterea la bucătărie până la rezolvarea corespondenței.

## Reper

[DelivCore · integrarea platformelor de livrare](https://delivcore.ro/integrare-platforme.html).

[Comenzi, preparare și livrare](README.md)
