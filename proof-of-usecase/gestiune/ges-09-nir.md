# GES-09 · Notă de recepție precompletată

Aplicația preia liniile facturii furnizorului și pregătește nota de recepție pentru verificare.

**Actor** — Gestionar

**Stare** — Funcțional local

Pentru o factură repartizată, fiecare recepție confirmată produce un NIR distinct. Nota se poate redeschide și tipări. Produsele respinse se înregistrează separat, cu motiv.

## Scenariu

Ana importă factura fictivă MV-42, care conține făină și zahăr. Furnizorul folosește un cod nou pentru zahăr.

## Criterii de acceptare

- [x] Ciorna notei de intrare și recepție (NIR) păstrează factura sursă, articolele, prețurile și cantitățile. Ana asociază zahărul cu articolul din gestiune.
- [x] Cât timp o linie rămâne neidentificată, ciorna nu actualizează stocul. O factură deja importată deschide nota existentă.

**Reper** — [Expressoft · Automatizarea recepției](https://expressoft.ro/automatizare-nir/).

[Gestiune, aprovizionare și producție](README.md)
