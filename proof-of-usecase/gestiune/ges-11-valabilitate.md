# GES-11 · Termene de valabilitate

Gestionarul identifică loturile care se apropie de expirare și verifică stocul rămas.

**Actor** — Gestionar

**Stare** — Funcțional local

În **Gestiune → Loturi**, filtrele separă expirările din următoarele două zile, stocul expirat și loturile cu dată necunoscută. Data limită poate fi aleasă și manual.

## Scenariu

La 10 martie, Ana filtrează loturile de lapte care expiră în următoarele două zile. Loturile L1 și L2 expiră pe 11 și 15 martie.

## Criterii de acceptare

- [x] Lista include doar L1 cu data de expirare, cantitatea rămasă și depozitul în care se află.
- [x] Un lot fără dată de valabilitate apare separat pentru verificare, fără o dată estimată automat.

**Reper** — [Expressoft · Gestiune și inventar](https://expressoft.ro/gestiune-si-inventar/).

[Gestiune, aprovizionare și producție](README.md)
