# GES-08 · Recepția mărfii

Gestionarul compară marfa livrată cu cea comandată și înregistrează numai cantitățile acceptate.

**Actor** — Gestionar

**Stare** — Funcțional local

Asociază comanda cu livrarea înainte de prima recepție. Stocul intră în gestiunea locației. Pentru a-l păstra în depozitul central, confirmă apoi un transfer către depozit.

## Scenariu

Din patru saci de făină comandați, Ana primește trei saci de câte 5 kg la depozitul central Miez.

## Criterii de acceptare

- [x] La confirmare, stocul crește cu 15 kg și comanda păstrează un rest de livrat de 5 kg.
- [x] Dacă Ana confirmă din nou aceeași recepție după o întrerupere, stocul rămâne la valoarea deja înregistrată.

**Reper** — [Expressoft · Comenzi către furnizori](https://expressoft.ro/comenzi-catre-furnizori/).

[Gestiune, aprovizionare și producție](README.md)
