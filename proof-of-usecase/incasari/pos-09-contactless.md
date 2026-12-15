# POS-09 · Plată contactless

Casierul trimite suma către terminal și așteaptă confirmarea plății contactless.

**Actor** — Casier

**Stare** — Propus

## Scenariu simulat

Pe o notă de 64 lei, casierul alege cardul. Terminalul simulat afișează suma și așteaptă apropierea cardului fictiv.

## Criterii de acceptare

- [ ] POS-ul marchează nota drept achitată doar când primește confirmarea pentru aceiași 64 lei.
- [ ] La refuz, soldul rămâne 64 lei. Casierul poate selecta o altă metodă.

## Reper

[Menisto](https://menisto.com/ro-ro) include plăți contactless în lista de funcții.

[Înapoi la încasări și contabilitate](README.md)
