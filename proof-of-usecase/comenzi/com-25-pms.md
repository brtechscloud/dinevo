# COM-25 · Integrare cu PMS hotelier

Recepția asociază consumația restaurantului cu sejurul activ din sistemul de gestiune hotelieră.

**Actor** — Recepționer

**Stare** — Propus

## Scenariu

Într-un PMS de test, sejurul S51 este activ pentru camera 12. Restaurantul solicită înregistrarea consumului de 86 lei.

## Criterii de acceptare

- Recepționerul verifică oaspetele și sejurul, apoi confirmă transferul.
- Fișa S51 conține o singură poziție de 86 lei cu referința comenzii, inclusiv după retrimitere.
- Dacă S51 s-a încheiat, transferul este refuzat chiar dacă alt oaspete a primit aceeași cameră.

## Reper

[DelivCore · restaurant și PMS hotelier](https://delivcore.ro/hotel.html).

[Comenzi, preparare și livrare](README.md)
