# MEN-02 · Export QR pentru tipar

Administratorul descarcă un cod QR vectorial pentru suporturile tipărite din local.

**Actor** — Administrator

**Stare** — Funcțional local

## Scenariu

La Atelier, administratorul deschide „Cod QR”, copiază adresa și descarcă fișierul SVG.

## Criterii de acceptare

- Fișierul se deschide independent și conține un cod lizibil.
- Adresa decodată coincide cu adresa din dialog.
- Dacă browserul refuză copierea, adresa rămâne selectabilă manual.

**Reper** — [Export SVG](../../src/features/qr/QRDialog.tsx)

[Înapoi la meniu și experiența clientului](README.md)
