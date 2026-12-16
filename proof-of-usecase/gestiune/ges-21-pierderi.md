# GES-21 · Pierderi și risipă

Gestionarul înregistrează cantitatea pierdută, lotul afectat și motivul scoaterii din stoc.

**Actor** — Gestionar

**Stare** — Parțial

Aplicația înregistrează motivul, cantitatea, autorul și costul cunoscut separat de consum. Pierderea se scade din stocul disponibil al ingredientului. Alegerea unui lot rămâne de implementat.

## Scenariu

Ana constată că o sticlă de sirop de 750 ml din lotul S2 s-a spart. Înainte de incident, lotul avea 3 litri.

## Criterii de acceptare

- [ ] Soldul lotului devine 2.250 ml. Fișa păstrează motivul „Ambalaj spart”, autorul și cantitatea, separat de consumul pentru preparate.
- [x] Fără motiv completat, operațiunea rămâne nesalvată și soldul inițial se păstrează.

**Reper** — [4Restaurants · Stocuri și aprovizionare](https://4restaurants.net/ro/servicii/stocuri-si-aprovizionare).

[Gestiune, aprovizionare și producție](README.md)
