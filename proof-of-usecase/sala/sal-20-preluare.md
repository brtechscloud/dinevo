# SAL-20 · Preluarea și închiderea cererii

Ospătarul preia solicitarea din coada localului și confirmă rezolvarea către client.

**Actor** — Ospătar

**Stare** — Funcțional local

## Scenariu

Alex și Mara văd cererea mesei 4. Alex o preia, ajunge la masă și selectează „Încheie” după servire.

## Criterii de acceptare

- Alex vede „Preluată de tine”, Mara vede „Preluată de un coleg”, iar clientul vede preluarea și apoi încheierea cererii.
- Dacă ambii încearcă preluarea simultan, doar unul obține cererea. Celălalt vede starea actualizată și nu poate încheia cererea colegului.

**Reper** — [Coada de servire dinevo.ro](../../src/features/service/Queue.tsx) și [regulile din PostgreSQL](../../supabase/migrations/20261215144200_service.sql)

[Rezervări și servire în sală](README.md)
