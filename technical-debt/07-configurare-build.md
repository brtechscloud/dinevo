# TD-07 · Verificarea configurației la build

Oprește buildul înainte să genereze o aplicație care se blochează la inițializarea [clientului Supabase](../src/shared/api/supabase.ts). Acoperă [configurația Vite](../vite.config.ts) și [previzualizarea pe telefon](../scripts/start-local.mjs).

- [ ] Într-un mediu izolat, `npm run build` eșuează când lipsește o variabilă necesară, URL-ul este invalid sau cheia nu este publicabilă. Mesajul indică variabila fără a-i tipări valoarea.
- [ ] Un build cu URL valid și cheie publicabilă reușește. Verifică și accesarea directă a unei rute de meniu cu o instanță locală funcțională.
- [ ] `npm run local` pornește fără fișier de mediu. În modul telefon, verifică încărcarea meniului prin proxy și adresa din QR. Nu salva adresele rețelei locale în depozit.
