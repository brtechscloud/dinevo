# TD-05 · De la salvare la meniul public

Automatizează în Playwright [scenariul în două ferestre](../README.md#încearcă-meniul-în-două-ferestre) cu două contexte de browser separate. Propunere de comandă `npm run test:e2e`.

- [ ] Un proprietar creează un cont fictiv în `/admin`. Un client fără sesiune deschide adresa din „Vezi meniul” și vede Cappuccino la 16 lei.
- [ ] Proprietarul salvează 17,50 lei. După reîncărcarea aceleiași adrese, clientul vede noul preț. Exemplul `/m/miez` rămâne la 16 lei.
- [ ] Simulează eșecul primei citiri după o salvare confirmată. Reîncercarea din interfață aduce datele actuale fără o a doua scriere.
- [ ] Întrerupe răspunsul după ce serverul a aplicat salvarea. Formularul păstrează ce a scris proprietarul, iar reîncercarea recitește lista fără să dubleze operația.
- [ ] Rulează pe desktop și pe ecran îngust, cu un cont nou la fiecare rulare. Așteaptă stări observabile în locul pauzelor fixe.
