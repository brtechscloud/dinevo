# SAL-18 · QR pentru punctul de servire

Administratorul generează un cod QR distinct pentru fiecare masă, zonă de bar sau cameră.

**Actor** — Administrator

**Stare** — Funcțional local

## Scenariu

La Atelier, administratorul adaugă „Masa 4” și „Bar 2” în „Puncte de servire”. Descarcă pentru fiecare câte un SVG.

## Criterii de acceptare

- Ambele coduri deschid același meniu cu etichete de servire diferite. Codul general al meniului rămâne independent de puncte.
- După eliminarea punctului „Bar 2”, codul acestuia nu mai permite cereri. Codul mesei 4 rămâne utilizabil.

**Reper** — [ModActiv Serve](https://modactiv.ro/serve)

[Rezervări și servire în sală](README.md)
