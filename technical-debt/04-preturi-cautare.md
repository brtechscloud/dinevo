# TD-04 · Prețuri și căutare

Adaugă teste unitare pentru [modelul meniului](../src/features/menu/model.ts). Ele trebuie să ruleze fără browser sau Docker. Propunere de comandă `npm run test:unit`.

- [ ] `asBani` convertește `0,01`, `17.5`, `17,50` și `9999,99` în 1, 1750, 1750 și respectiv 999999 de bani.
- [ ] Formularul poate distinge valorile valide de șirul gol, zero, valori negative, trei zecimale, litere și prețuri peste limită folosind rezultatul lui `asBani`.
- [ ] `asLei` afișează 1600 ca `16` și 1750 ca `17,50`. Conversia înapoi păstrează suma inclusiv la limite.
- [ ] `filterProducts` găsește „Limonadă” după „ LIMONADA ” și „lămâie” în descriere după „lamaie”. Verifică filtrarea simultană după categorie, căutarea goală și lipsa rezultatelor.
