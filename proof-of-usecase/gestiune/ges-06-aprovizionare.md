# GES-06 · Propuneri de aprovizionare

Aplicația propune cantitățile de cumpărat ținând cont de stoc și livrările confirmate.

**Actor** — Responsabil de achiziții

**Stare** — Funcțional local

Propunerea acoperă pragul și șapte zile de consum mediu. O comandă asociată facturii nu dublează cantitățile așteptate.

## Scenariu

La Miez, ținta este de 10 kg de cafea. Mai există 2 kg în depozit și un transport confirmat de 3 kg pentru mâine.

## Criterii de acceptare

- [x] Pentru mâine apare o propunere de 5 kg în așteptarea aprobării. Dacă transportul se anulează, necesarul recalculat devine 8 kg.
- [x] Dacă livrările acoperă deja ținta, aplicația nu propune o comandă suplimentară.

**Reper** — [4Restaurants · Stocuri și aprovizionare](https://4restaurants.net/ro/servicii/stocuri-si-aprovizionare).

[Gestiune, aprovizionare și producție](README.md)
