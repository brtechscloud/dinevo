# SAL-07 · Reprogramarea vizitei

Clientul schimbă ora sau mărimea grupului după verificarea disponibilității pentru noul interval.

**Actor** — Client

**Stare** — Propus

## Scenariu

Oana mută rezervarea de joi de la 18:00 la 19:30 și adaugă un al patrulea participant.

## Criterii de acceptare

- La confirmare se păstrează codul rezervării. Masa pentru patru persoane este alocată, iar intervalul inițial redevine disponibil.
- Dacă cele patru locuri nu mai sunt libere, rezervarea inițială rămâne intactă.

**Reper** — Ipoteză de produs

[Rezervări și servire în sală](README.md)
