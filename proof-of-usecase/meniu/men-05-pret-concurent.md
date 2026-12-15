# MEN-05 · Actualizarea prețului

Administratorul modifică prețul fără să piardă schimbările făcute din altă sesiune.

**Actor** — Administrator

**Stare** — Funcțional local

## Scenariu

Două file deschid același Cappuccino la 16 lei. Prima salvează 17,50 lei, iar a doua editează descrierea.

## Criterii de acceptare

- Prima modificare apare în meniul public la reîncărcare.
- A doua filă afișează conflictul și păstrează descrierea introdusă.
- Salvarea versiunii vechi este refuzată. După actualizarea formularului și confirmare, ambele schimbări se regăsesc în meniu.

**Reper** — [API-ul catalogului](../../src/features/catalog/api.ts)

[Înapoi la meniu și experiența clientului](README.md)
