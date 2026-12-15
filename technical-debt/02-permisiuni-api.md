# TD-02 · Cine poate modifica meniul

Automatizează verificarea [permisiunilor PostgreSQL](../supabase/migrations/) prin API-ul local. Folosește cheia publicabilă și trei sesiuni separate pentru un client anonim și doi proprietari, A și B. Propunere de comandă `npm run test:permissions`.

- [ ] Toți pot citi meniurile publice. Proiecția accesibilă prin API păstrează `owner_id` privat.
- [ ] A își poate modifica produsul. Clientul anonim și B nu pot modifica sau șterge produsul lui A. A nu poate muta produsul într-o categorie a lui B.
- [ ] Meniul demonstrativ Miez rămâne nemodificat pentru toate cele trei sesiuni.
- [ ] Cu versiunea corectă, un ID inexistent și un ID din alt meniu dau ambele HTTP 404. Cu versiune veche, ambele dau HTTP 409. Nicio cerere respinsă nu schimbă versiunea.
- [ ] Pentru fiecare operație refuzată, recitește datele înainte de a declara testul reușit. Verifică atât funcțiile RPC, cât și scrierile directe pe tabele.
