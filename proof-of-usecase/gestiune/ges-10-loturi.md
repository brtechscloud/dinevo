# GES-10 · Trasabilitatea loturilor

Gestionarul urmărește fiecare lot de la recepție până la consum sau transfer.

**Actor** — Gestionar

**Stare** — Parțial

NIR-ul păstrează lotul și data expirării. Transferurile și consumul operează pe ingredient și gestiune. Soldul fiecărui lot rămâne de implementat.

## Scenariu

La bar există două loturi de cafea. Ana transferă 300 g din lotul A7 către terasa Miez. Inițial, lotul avea 1 kg.

## Criterii de acceptare

- [ ] Istoricul lotului A7 leagă recepția de transfer și arată 700 g la bar și 300 g pe terasă.
- [ ] Dacă se solicită încă 800 g din A7 la bar, transferul este refuzat chiar dacă celălalt lot conține suficientă cafea.

**Reper** — [Expressoft · Gestiunea loturilor și operațiuni de stoc](https://docs.expressoft.ro/intrebari-frecvente-master-cloud).

[Gestiune, aprovizionare și producție](README.md)
