# SAL-24 · Alerte pentru solicitări întârziate

Responsabilul de sală primește o alertă când o solicitare rămâne nepreluată prea mult.

**Actor** — Responsabil de sală

**Stare** — Propus

## Scenariu

La Miez, pragul de intervenție este trei minute. O solicitare de la bar intră în coadă la 20:15 și rămâne nepreluată.

## Criterii de acceptare

- La 20:18 responsabilul vede punctul și durata așteptării. Preluarea de către un ospătar retrage alerta.
- Dacă solicitarea este preluată înainte de prag, nicio alertă nu este emisă. Reîmprospătarea cozii nu repetă alerta.

**Reper** — Ipoteză de produs

[Rezervări și servire în sală](README.md)
