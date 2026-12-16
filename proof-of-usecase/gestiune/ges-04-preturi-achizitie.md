# GES-04 · Prețuri de achiziție

Responsabilul de achiziții compară ultimul cost unitar al ingredientului la fiecare furnizor.

**Actor** — Responsabil de achiziții

**Stare** — Funcțional local

Istoricul compară prețuri în aceeași unitate de stoc. Fiecare sursă afișează ultimele cinci prețuri, iar comparația folosește ultimele două.

## Scenariu

Vlad compară cafea de la doi furnizori. Primul oferă o pungă de 500 g la 42 lei, al doilea un kilogram la 80 lei.

## Criterii de acceptare

- [x] Fișa arată 84 lei/kg și 80 lei/kg, data și furnizorul fiecărei recepții folosite.
- [x] Pentru un furnizor fără recepții confirmate apare „Preț necunoscut”, iar comparația îl exclude.

**Reper** — [Expressoft · Comenzi către furnizori](https://expressoft.ro/comenzi-catre-furnizori/).

[Gestiune, aprovizionare și producție](README.md)
