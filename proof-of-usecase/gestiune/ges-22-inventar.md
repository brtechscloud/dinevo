# GES-22 · Inventar fizic

Gestionarul compară cantitățile numărate cu soldurile înregistrate și verifică diferențele înaintea ajustării.

**Actor** — Gestionar

**Stare** — Funcțional local

În **Gestiune → Ingrediente → Inventar fizic**, gestionarul alege gestiunea, completează loturile verificate și confirmă diferențele. O revizie depășită cere recitirea mișcărilor și o nouă verificare.

## Scenariu

La închiderea barului Miez, Ana numără 17 sticle de apă. Fișa de magazie arată 20.

## Criterii de acceptare

- [x] Inventarul semnalează un minus de trei sticle. Soldul se schimbă la 17 numai după confirmarea diferenței de către persoana autorizată.
- [x] Dacă între numărare și confirmare apare un transfer, Ana vede noua mișcare și trebuie să reverifice diferența.

**Reper** — [FreyaPOS · Gestiune pentru restaurante](https://freyapos.ro/solutii/soft-vanzare-si-gestiune-restaurant/).

[Gestiune, aprovizionare și producție](README.md)
