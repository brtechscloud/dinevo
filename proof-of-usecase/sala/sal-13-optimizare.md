# SAL-13 · Optimizarea ocupării

Gazda alege masa recomandată pentru a păstra locuri disponibile grupurilor mai mari.

**Actor** — Gazdă

**Stare** — Propus

## Scenariu

La ora 19:00 sunt disponibile o masă de două locuri și una de șase. Sosește mai întâi un cuplu, apoi un grup de cinci.

## Criterii de acceptare

- Recomandarea inițială oferă cuplului masa mică. Grupul de cinci poate folosi masa mare fără mutarea altor clienți.
- Dacă masa mică este rezervată înainte de plecarea estimată a cuplului, recomandarea o exclude.

**Reper** — [ialoc Business](https://restaurant.ialoc.ro/management-rezervari-restaurant/)

[Rezervări și servire în sală](README.md)
