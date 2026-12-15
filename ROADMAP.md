# dinevo.ro · obiectiv P0–P3

Un local lucrează din aceeași aplicație de la deschiderea turei până la încasare, consum și analiză. Oaspetele păstrează meniul și QR-ul localului. Echipa vede operațiunile localului selectat, în limita rolului.

| Prioritate | Parcurs care trebuie să funcționeze | Module |
| --- | --- | --- |
| P0 | Administratorul creează zone, mese, terase, locuri la bar și camere, emite QR-uri și invită angajați. Personalul intră în tură, deschide, repartizează și închide sesiuni, primește solicitări și vede schimbările în timp real. | floor, team, service, guest |
| P1 | Clienții anonimi sau autentificați intră cu PIN, aleg modificatori și comandă separat sau împreună. Barul și bucătăria pregătesc produsele. Personalul împarte nota, înregistrează plăți și bacșiș. | ordering, orders, catalog |
| P2 | O comandă consumă ingredientele rețetei. Administratorul urmărește stocul, comandă marfă, recepționează, vede istoricul și preferințele clienților, fidelizarea, timpii, profitabilitatea și performanța echipei. | inventory, insights |
| P3 | Operatorul poate transmite date de vânzare către POS, lucra cu note pe cameră pentru PMS și prelua livrări. Conexiunile dependente de conturi și contracte comerciale intră în [datoria tehnică](technical-debt/README.md). | integrations |

## Criterii de livrare

- O singură aplicație și un singur model de identitate. PostgreSQL validează accesul, stările, cantitățile și sumele. Vizita leagă punctul de servire, oaspeții, comenzile și nota.
- Fiecare modul deține operațiile și interfața sa. Compoziția ecranelor, notificările și selecția localului rămân separate de logica produsului. Folosim [contractul comun](src/shared/workspace.ts) și contractul Supabase generat din schema aplicată.
- Păstrăm datele, adresele QR, identitatea localului și [brandbook-ul](brand/BRANDBOOK.md). Livrăm pe Supabase Free și OpenAI Sites, cu acces de pe telefon. Fără schimbări DNS, credențiale în surse sau ecrane pentru funcții indisponibile.
