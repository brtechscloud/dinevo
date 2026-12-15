# dinevo.ro

dinevo.ro reunește operațiunile unui restaurant într-o singură aplicație. [Inventarul de funcționalități](technical-debt.md) descrie ce funcționează local și ce urmează să validăm, de la rezervări și bucătărie la POS, gestiune și raportare. [Scenariile de utilizare](proof-of-usecase/README.md) includ parcursuri de test și sursele cercetării.

## Ce funcționează local

Clientul scanează codul și deschide meniul în browser, cu sau fără cont. Proprietarul poate schimba oferta și numele localului păstrând aceeași adresă și același cod QR.

Administratorul gestionează oferta, punctele de servire și echipa. Ospătarul vede solicitările localului, le preia și le închide. Clientul urmărește starea cererii direct din meniu.

Interfața folosește React, TypeScript și Vite. Supabase asigură autentificarea, API-ul PostgREST și baza de date PostgreSQL.

## Pornire locală

Ai nevoie de Node.js 24, npm și Docker configurat pentru containere Linux. Pornește Docker, apoi rulează comenzile din rădăcina depozitului.

```sh
npm ci
npm run local
```

[Meniu demonstrativ](http://127.0.0.1:5178/m/miez) · [Administrare](http://127.0.0.1:5178/admin) · [Cont și servire](http://127.0.0.1:5178/servire)

La prima pornire, [scriptul local](scripts/start-local.mjs) descarcă imaginile Docker necesare. Apoi pornește Supabase, aplică migrările restante și transmite către Vite adresa API și cheia publicabilă. Poți lucra fără cont Supabase extern și fără fișier `.env`.

**Pentru oprire**, apasă Ctrl+C în terminalul aplicației și rulează `npm run stop` pentru containere. Datele locale se păstrează.

> [!IMPORTANT]
> Folosește o rețea de încredere și date fictive. În [configurația locală](supabase/config.jsonc), confirmarea prin e-mail este dezactivată. Docker Desktop poate publica porturile pentru Auth și REST (`45321`) și PostgreSQL (`45322`) pe toate interfețele, chiar dacă previzualizarea pe telefon este oprită.

## Încearcă meniul în două ferestre

1. În `/admin`, creează un cont cu numele localului, o adresă de e-mail și o parolă de cel puțin 10 caractere. Pornești cu o copie a meniului fictiv Miez, cu trei categorii și opt produse.
2. Deschide linkul „Vezi meniul” într-o fereastră privată. Caută „Cappuccino” sau alege categoria „Cafea”. Prețul inițial este 16 lei.
3. În administrare, schimbă prețul la 17,50 lei și salvează. Reîncarcă pagina clientului. Noul preț apare la aceeași adresă. Exemplul public `/m/miez` rămâne la 16 lei.
4. În „Cod QR”, copiază adresa sau descarcă fișierul SVG. Pentru tipar, generează codul de pe domeniul stabil al meniului. Adresele locale servesc doar la testare.

### Două file editează același meniu

1. Deschide `/admin` în două file ale aceluiași cont și intră în editorul aceluiași produs în ambele.
2. În prima filă, schimbă prețul și salvează. În a doua, schimbă doar descrierea și apasă „Salvează modificările”.
3. A doua filă afișează prețul salvat în prima și păstrează descrierea scrisă de tine. Alege „Actualizează formularul”. Verifică datele și salvează din nou. Dacă ai editat același câmp în ambele file, decide ce valoare păstrezi înainte să salvezi.
4. Reîncarcă linkul meniului în fereastra privată. Clientul vede prețul nou și descrierea actualizată.

Versiunea este comună meniului. Poți primi avertismentul și după o modificare la alt produs. Dacă se întrerupe conexiunea, folosește „Reîncearcă citirea” sau „Reîncarcă lista”. Ambele verifică ce există pe server fără a retrimite salvarea. Textul nesalvat se păstrează cât timp formularul rămâne deschis.

### Test pe telefon în aceeași rețea

Oprește serverul Vite cu Ctrl+C. În comanda de mai jos, înlocuiește `<IP_PRIVAT>` cu adresa IPv4 privată a calculatorului, fără paranteze unghiulare.

```sh
npm run local -- <IP_PRIVAT>
```

Deschide administrarea pe calculator la `http://127.0.0.1:5178/admin`. Telefonul primește o versiune statică pe portul `5179`. Proxy-ul deservește citirea meniului și cele trei RPC-uri de client anonim pentru punctul de servire, solicitare și stare. Repornește comanda după modificări în codul interfeței. Pentru modificări în catalog, reîncarcă pagina de pe telefon.

## Cereri de servire

1. Ca administrator, din „Servire” deschide „Puncte de servire”. Adaugă „Masa 4”, „Bar” sau „Camera 12”. Fiecare punct are un QR propriu. Cel general rămâne pentru consultarea meniului.
2. În „Echipă” generează un cod de invitație. Într-un profil separat, creează un cont în `/servire`, alege „Alătură-te echipei” și introdu codul plus un nume distinct în local. Codul este valabil 15 minute și se consumă la prima înscriere reușită.
3. Ca vizitator, deschide linkul punctului și alege „Cheamă personalul”. Opțional, autentifică-te înainte. Cererea activă se păstrează la reîncărcarea filei.
4. Ca ospătar, alege „Preia”, apoi „Încheie”. Clientul vede starea actualizată la următoarea citire, aproximativ la patru secunde. Un punct poate avea o singură cerere activă.

Codul QR identifică punctul. Oricine are linkul poate solicita servirea. Confirmarea ocupării și verificarea prezenței fizice rămân de implementat.

## Ce poate face fiecare

| Rol | Acces |
| --- | --- |
| Anonim | Citește meniul, caută inclusiv fără diacritice și filtrează după categorie. Poate cere servire prin QR-ul punctului. |
| Client autentificat | Are același acces la meniu și poate iniția o cerere asociată contului. |
| Angajat · ospătar | Vede coada localului, preia o cerere și o închide dacă îi este atribuită. |
| Administrator · proprietar | Administrează localul, produsele, categoriile, disponibilitatea, punctele de servire și echipa. Poate prelua și închide solicitări. |

Același cont poate administra un local și lucra în echipa altuia. Revocarea accesului unui ospătar mută solicitările sale active înapoi în coadă.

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

Verifică proiectul țintă și lista [migrărilor](supabase/migrations/). După meniuri și categorii urmează [versiunea catalogului](supabase/migrations/20261215000300_catalog_revision.sql) și [răspunsurile pentru elementele indisponibile](supabase/migrations/20261215000400_missing_items.sql). Comanda următoare aplică migrările restante.

> [!IMPORTANT]
> Actualizează împreună baza și interfața. Versiunea anterioară a editorului folosește operații de scriere retrase. Încheie editările și reîncarcă filele de administrare după actualizare. Adresele publice și codurile QR rămân valabile.

```sh
npx supabase db push --remote
```

În CLI 3.6, `db push` fără `--remote` vizează baza locală. Instanța completă include [servirea](supabase/migrations/20261215144200_service.sql) și [unicitatea numelor](supabase/migrations/20261215144800_staff_names.sql). Expune prin API doar schema `public`.

1. Copiază [.env.example](.env.example) în `.env.local` și completează `VITE_SUPABASE_URL` și `VITE_SUPABASE_PUBLISHABLE_KEY` cu valorile din proiect. Folosește [cheia publicabilă](https://supabase.com/docs/guides/api/api-keys) cu prefixul `sb_publishable_`. Orice valoare `VITE_*` folosită de interfață poate fi citită în browser.
2. Configurează în Supabase Auth [adresa aplicației și redirecționările permise](https://supabase.com/docs/guides/auth/redirect-urls). Dacă proiectul cere confirmare, deschide linkul primit prin e-mail înainte de autentificare.
3. Rulează `npm run dev` pentru a folosi proiectul găzduit în dezvoltare. `npm run local` selectează întotdeauna instanța Docker.
4. `npm run build` verifică TypeScript și generează `dist/`. Serverul trebuie să servească `index.html` pentru `/admin`, `/servire` și `/m/<slug>`. Permite în Auth întoarcerea la aceste rute pe domeniul aplicației. Pentru confirmări trimise în afara echipei configurează [SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## Contribuții

Consultă [arhitectura](ARCHITECTURE.md), [brandbook-ul](brand/index.html), [ghidul vizual al interfeței](DESIGN.md) și [instrucțiunile de lucru](AGENTS.md). [Datoria tehnică](technical-debt/README.md) păstrează sarcinile de inginerie și automatizare.

După o schimbare a schemei, pornește `npm run local` pentru aplicarea migrărilor și rulează `npm run db:types` într-un al doilea terminal. Include [contractul TypeScript](src/shared/api/database.types.ts) în aceeași schimbare cu migrarea. Verifică-l fără rescriere cu `npm run db:types:check`. Ambele comenzi citesc schema `public` din instanța locală. Buildul folosește contractul din depozit și nu necesită Docker.

## Proveniența codului

[Codul publicat inițial](https://github.com/brtechscloud/qr-menu/tree/16ebae7f8267516426f8e0ea8e63ea2d5dbf02eb) păstrează [licența MIT](LICENSE.upstream).
