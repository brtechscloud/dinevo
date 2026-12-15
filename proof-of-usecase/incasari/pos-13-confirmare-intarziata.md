# POS-13 · Recuperarea unei plăți întrerupte

Casierul verifică rezultatul unei plăți întrerupte înainte de a relua încasarea.

**Actor** — Casier

**Stare** — Propus

## Scenariu simulat

Terminalul simulează aprobarea a 42 lei, dar răspunsul întârzie. Casierul redeschide nota și verifică referința inițială.

## Criterii de acceptare

- [ ] Până la clarificare, plata apare în verificare. Confirmarea întârziată închide soldul de 42 lei.
- [ ] Dacă simulatorul repetă confirmarea, rămâne o singură încasare de 42 lei.

## Reper

Ipoteză de produs pentru dinevo.ro, de verificat cu echipa localului.

[Înapoi la încasări și contabilitate](README.md)
