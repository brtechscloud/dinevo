# GES-20 · Consum automat din rețetă

Aplicația scade din stoc ingredientele aferente porțiilor vândute după confirmarea plății integrale.

**Actor** — Gestionar

**Stare** — Propus

În fluxul local, [consumul FEFO](../../docs/trasabilitate-loturi.md) are loc la acceptarea comenzii. Plata ulterioară nu mai scade stocul. Scenariul de mai jos descrie o politică alternativă de consum la plată.

## Scenariu propus

La Miez se vând trei cappuccino. Rețeta fiecărei băuturi prevede 18 g de cafea și 150 ml de lapte. Plata se face în două tranșe.

## Criterii de acceptare

- [ ] După prima tranșă, soldurile rămân intacte. La plata integrală, fișa de magazie arată un consum de 54 g de cafea și 450 ml de lapte.
- [ ] Dacă aceeași confirmare de plată sosește de două ori, stocul scade o singură dată.

**Reper** — [4Restaurants · Stocuri și aprovizionare](https://4restaurants.net/ro/servicii/stocuri-si-aprovizionare).

[Gestiune, aprovizionare și producție](README.md)
