# POS-20 · Export contabil

Contabilul exportă documentele localului pentru perioada aleasă și verifică totalurile înaintea predării.

**Actor** — Contabil autorizat în local

**Stare** — Propus

## Scenariu simulat

Contabilul selectează Miez și luna noiembrie. Setul fictiv conține trei facturi de 20, 50 și 90 lei și o factură emisă în decembrie.

## Criterii de acceptare

- [ ] Previzualizarea și fișierul de test conțin aceleași trei facturi, în total 160 lei. Documentul din decembrie este exclus.
- [ ] Dacă un document aparține altei locații, acesta lipsește atât din previzualizare, cât și din export.

## Reper

[VisualTech RMS](https://rms.visualtech.ro/) prezintă exportul documentelor pentru contabilitate.

[Înapoi la încasări și contabilitate](README.md)
