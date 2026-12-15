# TD-03 · Instalare și actualizare fără pierderi

Rulează [migrările](../supabase/migrations/) în ordine pe două baze locale temporare. Păstrează intactă baza folosită de dezvoltator. Propunere de comandă `npm run test:migrations`.

- [ ] Pe baza goală se aplică toate migrările. Miez are trei categorii și opt produse, iar un cont nou primește o copie independentă.
- [ ] Pe a doua bază aplică migrările până la [catalogul fără versiuni](../supabase/migrations/20261215000200_catalog.sql) inclusiv. Creează un meniu, schimbă prețul și disponibilitatea și înregistrează identificatorii, adresa și ordinea produselor.
- [ ] Aplică migrările rămase. Compară datele cu valorile înregistrate și verifică o salvare validă cu noul contract. Confirmă că vechiul PATCH pe preț este refuzat.
- [ ] A doua rulare a comenzii pornește din nou în medii izolate, inclusiv după un test întrerupt.
