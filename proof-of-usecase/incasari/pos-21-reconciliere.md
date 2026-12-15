# POS-21 · Reconcilierea încasărilor

Responsabilul compară încasările pe metode cu numerarul numărat și totalul terminalului.

**Actor** — Responsabil de tură

**Stare** — Propus

## Scenariu simulat

Tura începe cu 250 lei. Casierul înregistrează vânzări de 450 lei în numerar și 300 lei cu cardul. Sertarul conține 695 lei, iar terminalul simulat confirmă 300 lei.

## Criterii de acceptare

- [ ] Ecranul afișează un minus de 5 lei la numerar și diferență zero la card.
- [ ] Dacă lipsește totalul terminalului, verificarea cardului rămâne deschisă până la primirea acestuia.

## Reper

[VisualTech RMS](https://rms.visualtech.ro/plati-pos-restaurant.html) descrie încasările la POS și verificarea lor.

[Înapoi la încasări și contabilitate](README.md)
