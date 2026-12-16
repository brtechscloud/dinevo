# GES-13 · Transfer între depozite

Gestionarul mută marfa între depozite și verifică soldurile ambelor gestiuni după transfer.

**Actor** — Gestionar

**Stare** — Funcțional local

Expedierea scade soldul sursei și înregistrează marfa în tranzit. Primirea sau refuzul încheie transferul cu aceeași referință.

## Scenariu

Ana mută 4 litri de sirop din depozitul central Miez, unde sunt 10 litri, la barul care mai are 1 litru.

## Criterii de acceptare

- [x] După confirmare, depozitul are 6 litri, iar barul 5 litri. Ambele mișcări au același număr de transfer.
- [x] Dacă depozitul de destinație devine indisponibil înainte de salvare, niciun sold nu se schimbă.

**Reper** — [FreyaPOS · Transferuri între gestiuni](https://helpcenter.freyapos.ro/docs/subiecte/stocuri/transferuri-intre-gestiuni/).

[Gestiune, aprovizionare și producție](README.md)
