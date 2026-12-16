# GES-10 · Trasabilitatea loturilor

Gestionarul urmărește fiecare lot de la recepție până la consum sau transfer.

**Actor** — Gestionar

**Stare** — Funcțional local

[Gestiune → Loturi](../../docs/trasabilitate-loturi.md) afișează documentul de intrare și mișcările pe lot. Soldurile din alte locații apar numai pentru gestiunile la care operatorul are acces.

## Scenariu

La bar există două loturi de cafea. Ana transferă 300 g din lotul A7 către terasa Miez. Inițial, lotul avea 1 kg.

## Criterii de acceptare

- [x] Istoricul lotului A7 leagă recepția de transfer și arată 700 g la bar și 300 g pe terasă.
- [x] Dacă se solicită încă 800 g din A7 la bar, transferul este refuzat chiar dacă celălalt lot conține suficientă cafea.

**Reper** — [Expressoft · Gestiunea loturilor și operațiuni de stoc](https://docs.expressoft.ro/intrebari-frecvente-master-cloud).

[Gestiune, aprovizionare și producție](README.md)
