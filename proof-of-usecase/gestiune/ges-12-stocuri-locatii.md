# GES-12 · Stocuri pe locații

Administratorul verifică stocurile pe fiecare locație și depozit la care are acces.

**Actor** — Administrator

**Stare** — Funcțional local

Centralizatorul include doar locațiile autorizate pentru rapoarte. Soldurile cer acces la stoc, iar valorile cer și acces la costuri.

## Scenariu

Miez are două locații. La Centru se găsesc 4 kg de cafea în depozit și 1 kg la bar. La Parc sunt 3 kg.

## Criterii de acceptare

- [x] Administratorul ambelor locații vede 5 kg la Centru, 3 kg la Parc și 8 kg în total.
- [x] Un gestionar cu acces doar la Centru vede 5 kg. Nici totalul, nici căutarea nu dezvăluie cantitățile de la Parc.

**Reper** — [Expressoft · Gestiune și inventar](https://expressoft.ro/gestiune-si-inventar/).

[Gestiune, aprovizionare și producție](README.md)
