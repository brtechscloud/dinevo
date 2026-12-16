# ECH-13 · Am uitat parola

Utilizatorul solicită un link prin e-mail, schimbă parola și reintră în cont.

**Actor** — Administrator, angajat sau client

**Stare** — Funcțional local

## Scenariu

Ana deschide „Intră în cont”, alege „Am uitat parola” și trimite adresa contului. Din e-mail deschide linkul, verifică adresa afișată și scrie de două ori parola nouă. Apoi intră în cont cu parola aleasă.

## Criterii de acceptare

- Formularul păstrează adresa introdusă și afișează același mesaj pentru o adresă înregistrată și una necunoscută.
- Linkul deschide formularul pentru adresa din mesaj, inclusiv când în altă filă este deschis un alt cont.
- Parola are cel puțin 10 caractere. Confirmarea trebuie să coincidă. Parola veche este refuzată.
- Un link folosit sau expirat permite o nouă cerere. Nu deschide formularul de schimbare pentru alt cont.
- După salvare, utilizatorul intră cu parola nouă. Un client care a pornit din meniul mesei revine la același URL.

**Reper** — [Resetarea parolei în mediul local](../../docs/operations.md#resetarea-parolei)

[Înapoi la lista de funcționalități](README.md)
