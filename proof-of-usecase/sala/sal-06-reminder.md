# SAL-06 · Reamintire prin SMS

Clientul primește înaintea vizitei un mesaj cu ora rezervării și opțiunea de reconfirmare.

**Actor** — Client

**Stare** — Propus

## Scenariu

Mara are o rezervare la 20:00. Restaurantul trimite reamintiri cu două ore înainte. Mara deschide mesajul și își reconfirmă vizita.

## Criterii de acceptare

- Un singur mesaj pleacă la 18:00. În registru apare ora reconfirmării, iar locurile rămân alocate.
- Dacă Mara a anulat la 17:55, mesajul programat este suprimat.

**Reper** — [ialoc Business](https://restaurant.ialoc.ro/management-rezervari-restaurant/)

[Rezervări și servire în sală](README.md)
