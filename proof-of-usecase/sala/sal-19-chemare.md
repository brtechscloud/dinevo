# SAL-19 · Chemarea ospătarului

Clientul cheamă personalul prin codul mesei și urmărește starea cererii pe telefon.

**Actor** — Client anonim sau autentificat

**Stare** — Funcțional local

## Scenariu

Doi clienți de la masa 4 deschid meniul și apasă simultan „Cheamă personalul”. Un client reîncarcă pagina înaintea preluării.

## Criterii de acceptare

- Echipa vede o singură cerere activă pentru masa 4. Clientul vede starea curentă și după reîncărcarea aceleiași file.
- O adresă cu identificator de punct inexistent afișează un mesaj de eroare și nu creează cereri.

**Reper** — [ModActiv Serve](https://modactiv.ro/serve)

[Rezervări și servire în sală](README.md)
