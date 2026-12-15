# MEN-06 · Disponibilitate manuală

Administratorul marchează preparatele epuizate și le reactivează când devin din nou disponibile.

**Actor** — Administrator

**Stare** — Funcțional local

## Scenariu

La Atelier se vinde ultimul croasant. Administratorul îl marchează epuizat, apoi îl reactivează după următoarea coacere.

## Criterii de acceptare

- Clientul vede eticheta „Epuizat” pe același produs după reîncărcare.
- Reactivarea elimină eticheta și păstrează categoria și prețul.
- Un cont din alt local nu poate modifica disponibilitatea croasantului.

**Reper** — [Editorul de produs](../../src/features/catalog/ProductForm.tsx)

[Înapoi la meniu și experiența clientului](README.md)
