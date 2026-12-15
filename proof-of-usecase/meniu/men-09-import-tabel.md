# MEN-09 · Import Excel și CSV

Administratorul importă produse dintr-un tabel și verifică rândurile problematice înaintea publicării.

**Actor** — Administrator

**Stare** — Propus

## Scenariu

Atelier importă 30 de produse dintr-un fișier CSV, inclusiv un produs cu prețul „16,50” și unul fără denumire.

## Criterii de acceptare

- Previzualizarea asociază coloanele cu numele, categoria, cantitatea și prețul.
- Prețul de 16,50 lei este interpretat ca 1.650 bani.
- Rândul fără denumire este semnalat prin număr și nu intră în meniu fără corectare.

**Reper** — [GoLoko](https://go-loko.ro/)

[Înapoi la meniu și experiența clientului](README.md)
