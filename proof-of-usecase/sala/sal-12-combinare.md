# SAL-12 · Combinarea automată a meselor

Sistemul propune mese alăturate din aceeași zonă pentru grupurile care depășesc capacitatea individuală.

**Actor** — Gazdă

**Stare** — Propus

## Scenariu

Un grup de șase persoane dorește să stea în interior. Mesele 4 și 5 au patru și două locuri, sunt alăturate și se pot uni.

## Criterii de acceptare

- O singură rezervare blochează ambele mese pe întreaga durată. Anularea le eliberează împreună.
- Dacă masa 5 este deja alocată, sistemul exclude combinația și evită asocierea cu o masă de pe terasă.

**Reper** — [ModActiv Serve](https://modactiv.ro/serve)

[Rezervări și servire în sală](README.md)
