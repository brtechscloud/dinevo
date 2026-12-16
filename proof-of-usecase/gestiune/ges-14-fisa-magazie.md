# GES-14 · Fișa de magazie

Gestionarul verifică intrările, ieșirile și soldul unui ingredient în ordinea operațiunilor.

**Actor** — Gestionar

**Stare** — Parțial

Gestiune → Mișcări arată ultimele 100 de operațiuni, cantitatea, soldul și motivul. Legătura directă către fiecare document sursă rămâne de implementat.

## Scenariu

Stocul inițial de zahăr la Miez este de 5 kg. Ana înregistrează o recepție de 4 kg și un consum de 2 kg.

## Criterii de acceptare

- [ ] Fișa indică soldurile succesive de 5, 9 și 7 kg. Fiecare mișcare deschide documentul care a generat-o.
- [x] O recepție rămasă în ciornă nu modifică soldul și nu apare între mișcările confirmate.

**Reper** — [Expressoft · Gestiune și inventar](https://expressoft.ro/gestiune-si-inventar/).

[Gestiune, aprovizionare și producție](README.md)
