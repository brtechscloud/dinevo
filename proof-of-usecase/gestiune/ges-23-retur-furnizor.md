# GES-23 · Retur către furnizor

Gestionarul returnează marfa necorespunzătoare și leagă cantitatea restituită de recepția inițială.

**Actor** — Gestionar

**Stare** — Funcțional local

Returul scade din stoc cel mult cantitatea nereturnată din nota de recepție și soldul aceluiași lot în gestiunile locației. Mișcarea păstrează numărul notei și motivul.

## Scenariu

Miez returnează la Moara Verde un sac de 5 kg din cei trei primiți prin recepția R-14.

## Criterii de acceptare

- [x] Fișa de magazie afișează ieșirea de 5 kg, motivul și trimiterea la R-14. Recepția inițială rămâne vizibilă cu 15 kg.
- [x] Dacă sacii din recepție au fost deja consumați integral, aplicația refuză returul și indică soldul disponibil.

**Reper** — Ipoteză de produs pentru dinevo.ro.

[Gestiune, aprovizionare și producție](README.md)
