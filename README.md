# QR Menu Community

Meniu digital open source pentru restaurante, baruri și cafenele, disponibil sub [licența MIT](LICENSE). Clientul scanează codul de pe masă și deschide meniul în browser, fără cont. Proprietarul poate schimba oferta și numele localului păstrând aceeași adresă și același cod QR.

Interfața folosește React, TypeScript și Vite. Supabase asigură autentificarea, API-ul PostgREST și baza de date PostgreSQL.

## Pornire locală

Ai nevoie de Node.js 24, npm și Docker configurat pentru containere Linux. Pornește Docker, apoi rulează comenzile din rădăcina depozitului.

```sh
npm ci
npm run local
```

[Deschide meniul Miez](http://127.0.0.1:5178/m/miez) · [Administrează localul tău](http://127.0.0.1:5178/admin)

La prima pornire, [scriptul local](scripts/start-local.mjs) descarcă imaginile Docker necesare. Apoi pornește Supabase, aplică migrările restante și transmite către Vite adresa API și cheia publicabilă. Poți lucra fără cont Supabase extern și fără fișier `.env`.

**Pentru oprire**, apasă Ctrl+C în terminalul aplicației și rulează `npm run stop` pentru containere. Datele locale se păstrează.

> [!IMPORTANT]
> Folosește o rețea de încredere și date fictive. În [configurația locală](supabase/config.jsonc), confirmarea prin e-mail este dezactivată. Docker Desktop poate publica porturile pentru Auth și REST (`45321`) și PostgreSQL (`45322`) pe toate interfețele, chiar dacă previzualizarea pe telefon este oprită.

## Încearcă meniul în două ferestre

1. În `/admin`, creează un cont cu numele localului, o adresă de e-mail și o parolă de cel puțin 10 caractere. Pornești cu o copie a meniului fictiv Miez, cu trei categorii și opt produse.
2. Deschide linkul „Vezi meniul” într-o fereastră privată. Caută „Cappuccino” sau alege categoria „Cafea”. Prețul inițial este 16 lei.
3. În administrare, schimbă prețul la 17,50 lei și salvează. Reîncarcă pagina clientului. Noul preț apare la aceeași adresă. Exemplul public `/m/miez` rămâne la 16 lei.
4. În „Cod QR”, copiază adresa sau descarcă fișierul SVG. Pentru tipar, generează codul de pe domeniul stabil al meniului. Adresele locale servesc doar la testare.

### Test pe telefon în aceeași rețea

Oprește serverul Vite cu Ctrl+C. În comanda de mai jos, înlocuiește `<IP_PRIVAT>` cu adresa IPv4 privată a calculatorului, fără paranteze unghiulare.

```sh
npm run local -- <IP_PRIVAT>
```

Deschide administrarea pe calculator la `http://127.0.0.1:5178/admin` și scanează codul din meniul tău. Telefonul primește o versiune statică pe portul `5179`. Serverul de previzualizare acceptă doar GET și HEAD, iar proxy-ul deservește citirea meniului. Repornește comanda după modificări în codul interfeței. Pentru modificări în catalog, reîncarcă pagina de pe telefon.

## Ce poate face fiecare

| Rol | Acces |
| --- | --- |
| Client | Citește meniul, filtrează după categorie și caută în nume și descrieri, inclusiv fără diacritice. Vede cantitatea, prețul și disponibilitatea. |
| Proprietar | Administrează un singur meniu per cont. Poate schimba numele localului. Adaugă, editează, reordonează și șterge categorii și produse. Mută produsele între categorii și le marchează ca epuizate. |

În editorul de produse poți schimba numele, descrierea, cantitatea, prețul, fotografia și disponibilitatea. Prețurile acceptate sunt între 0,01 și 9.999,99 lei, stocate în bani întregi. Poți șterge o categorie după ce ai mutat sau șters toate produsele din ea.

Pentru fotografii proprii, introdu un URL HTTPS public. Browserul le încarcă direct de la sursă. Aplicația nu găzduiește fișiere încărcate de utilizatori.

**Toate meniurile sunt publice** și pot fi enumerate prin API. Identificatorul din `/m/<slug>` servește la găsirea meniului. Coloana `owner_id` rămâne privată. [Politicile RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), permisiunile pe coloane și funcțiile SQL verifică dreptul de scriere în baza de date. Miez nu are proprietar și rămâne disponibil doar pentru citire.

## Conectare la un proiect Supabase găzduit

Folosește un proiect dedicat, cu API-ul de date activ și autentificare prin e-mail. După `npm ci`, rulează comenzile de mai jos cu Supabase CLI 3.6 inclus în proiect. Înlocuiește `<PROJECT_REF>` cu identificatorul proiectului tău.

```sh
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
npx supabase db push --remote --dry-run
```

Verifică proiectul țintă și lista migrărilor. Pe o bază nouă se aplică întâi [meniurile și produsele](supabase/migrations/20261215000100_menu.sql), apoi [categoriile și editarea catalogului](supabase/migrations/20261215000200_catalog.sql). Comanda următoare aplică migrările restante.

```sh
npx supabase db push --remote
```

În CLI 3.6, `db push` fără `--remote` vizează baza locală. Păstrează schema `qr_menu_internal` în afara schemelor expuse prin API.

1. Copiază [.env.example](.env.example) în `.env.local` și completează `VITE_SUPABASE_URL` și `VITE_SUPABASE_PUBLISHABLE_KEY` cu valorile din proiect. Folosește [cheia publicabilă](https://supabase.com/docs/guides/api/api-keys) cu prefixul `sb_publishable_`. Orice valoare `VITE_*` folosită de interfață poate fi citită în browser.
2. Configurează în Supabase Auth [adresa aplicației și redirecționările permise](https://supabase.com/docs/guides/auth/redirect-urls). Dacă proiectul cere confirmare, deschide linkul primit prin e-mail înainte de autentificare.
3. Rulează `npm run dev` pentru a folosi proiectul găzduit în dezvoltare. `npm run local` selectează întotdeauna instanța Docker.
4. `npm run build` verifică TypeScript și generează `dist/`. Serverul care livrează fișierele trebuie să servească `index.html` și la accesarea directă a rutelor `/admin` și `/m/<slug>`.

## Contribuții

Consultă [arhitectura](ARCHITECTURE.md), [ghidul vizual](DESIGN.md) și [instrucțiunile de lucru](AGENTS.md).
