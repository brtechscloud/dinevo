# GES-05 · Praguri de stoc

Gestionarul primește alerte când stocul unui ingredient atinge limita stabilită pentru depozit.

**Actor** — Gestionar

**Stare** — Propus

## Scenariu propus

Ana stabilește pentru barul Miez o limită minimă de 2 kg de cafea și una maximă de 10 kg. Un consum reduce stocul de la 2,1 la 2 kg.

## Criterii de acceptare

- [ ] Apare o singură alertă cu localul, depozitul și cantitatea. O recepție care ridică stocul la 5 kg stinge alerta.
- [ ] Dacă limita minimă depășește maximul, aplicația păstrează pragurile anterioare și indică problema.

**Reper** — [Expressoft · Gestiune și inventar](https://expressoft.ro/gestiune-si-inventar/).

[Gestiune, aprovizionare și producție](README.md)
