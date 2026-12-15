# TD-01 · Două salvări pe același produs

Automatizează regresia în care editarea descrierii readuce prețul vechi. Folosește două sesiuni ale aceluiași proprietar și [API-ul de catalog](../src/features/catalog/api.ts) cu Supabase local. Propunere de comandă `npm run test:concurrency`.

- [ ] Ambele sesiuni citesc aceeași versiune a meniului, cu produsul Cappuccino la 16 lei. Prima salvează 17,50 lei. A doua schimbă numai descrierea folosind versiunea veche.
- [ ] A doua salvare primește HTTP 409. Recitirea independentă confirmă 17,50 lei și descrierea inițială.
- [ ] După recitire, proprietarul poate aplica descrierea nouă fără să piardă prețul.
- [ ] Două scrieri lansate simultan cu aceeași versiune produc exact un succes și un conflict. Verifică datele câștigătoare fără a presupune ordinea răspunsurilor.
