# GES-09 · Notă de recepție precompletată

Aplicația preia liniile facturii furnizorului și pregătește nota de recepție pentru verificare.

**Actor** — Gestionar

**Stare** — Propus

## Scenariu propus

Ana importă factura fictivă MV-42, care conține făină și zahăr. Furnizorul folosește un cod nou pentru zahăr.

## Criterii de acceptare

- [ ] Ciorna notei de intrare și recepție (NIR) păstrează factura sursă, articolele, prețurile și cantitățile. Ana asociază zahărul cu articolul din gestiune.
- [ ] Cât timp o linie rămâne neidentificată, ciorna nu actualizează stocul. O factură deja importată deschide nota existentă.

**Reper** — [Expressoft · Automatizarea recepției](https://expressoft.ro/automatizare-nir/).

[Gestiune, aprovizionare și producție](README.md)
