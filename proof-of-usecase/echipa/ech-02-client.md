# ECH-02 · Cont de client

Clientul se autentifică din meniul mesei și revine la același punct de servire.

**Actor** — Client

**Stare** — Funcțional local

## Scenariu

La Masa 4, Radu deschide formularul de acces din meniul scanat și intră în cont.

## Criterii de acceptare

- După autentificare, meniul păstrează localul și Masa 4. Cererea nouă este asociată contului.
- O destinație externă introdusă în locul adresei meniului nu poate redirecționa clientul.

**Reper** — [Modelul local de identitate și servire](../../ARCHITECTURE.md#identitate-și-servire)

[Înapoi la lista de funcționalități](README.md)
