# dinevo.ro

dinevo.ro reunește operațiunile unei locații HoReCa, de la restaurant și bar până la cazare. [Inventarul de funcționalități](technical-debt.md) și [scenariile de utilizare](proof-of-usecase/README.md) includ parcursuri de test și sursele cercetării.

## Ce funcționează local

Clientul scanează codul și deschide meniul în browser, cu sau fără cont. Proprietarul poate schimba oferta și numele localului păstrând aceeași adresă și același cod QR.

[Obiectivul P0–P3](ROADMAP.md) acoperă sala, echipa, comenzile, bucătăria, notele de plată, gestiunea, clienții, rapoartele și schimbul de date cu alte sisteme. [Spațiul echipei](https://qr-menu-community.able-coot-3003.chatgpt.site/servire) și [meniul Miez](https://qr-menu-community.able-coot-3003.chatgpt.site/m/miez) sunt disponibile și pe OpenAI Sites.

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

Deschide administrarea pe calculator la `http://127.0.0.1:5178/admin`. Telefonul primește o versiune statică pe portul `5179`. Proxy-ul deservește citirea meniului și operațiile anonime de rezervare, servire, participare prin PIN, opțiuni, coș și comenzi. Repornește comanda după modificări în codul interfeței. Pentru modificări în catalog, reîncarcă pagina de pe telefon.

## Cereri de servire

1. Ca administrator, deschide „Planul locației” în `/servire`. Creează planul și adaugă „Masa 4”, „Bar” sau „Camera 12”. Fiecare punct are un QR propriu. QR-ul general deschide meniul și cererile de rezervare.
2. În „Echipă” generează un cod de invitație. Într-un profil separat, creează un cont în `/servire`, alege „Alătură-te echipei” și introdu codul plus un nume distinct în local. Codul este valabil 15 minute și se consumă la prima înscriere reușită.
3. Ca vizitator, deschide linkul punctului și alege „Cheamă personalul”. Opțional, autentifică-te înainte. Cererea activă se păstrează la reîncărcarea filei.
4. Ca ospătar, alege „Preia”, apoi „Încheie”. Clientul vede starea actualizată la următoarea citire, aproximativ la patru secunde. Un punct poate avea o singură cerere activă.

## Planul locației și rezervări

Aceste funcții sunt disponibile local. O locație poate avea mai multe spații, fiecare cu propriile niveluri. De exemplu, „Restaurant → Parter → Masa 4” și „Pensiune → Parter → Camera 12” pot coexista. Zona grupează punctele în lista de lucru, independent de poziția din plan.

1. În [Planul locației](http://127.0.0.1:5178/servire#sala), administratorul alege **Creează planul** sau **Editează planul**. Definește dimensiunile în metri, modifică forma prin colțuri, desenează pereții între două puncte și adaugă uși pe laturi. O ușă are lățime, poziție și sens de deschidere.
2. În **De așezat**, trage punctul pe plan sau apasă pe el pentru o poziție liberă. Apoi trage-l în poziția dorită. Săgețile mută punctul cu 10 cm, iar Shift cu săgeți îl mută cu 50 cm. Pentru transfer între niveluri folosește **Scoate din plan**, schimbă nivelul și reașază punctul. **Salvează planul** aplică modificările tuturor nivelurilor. Detaliile și QR-ul punctului se păstrează separat.
3. În meniul general al locației, oaspetele alege **Solicită o rezervare**. Cererea indică spațiul, tipul, numărul de persoane și perioada. Intervalul inițial este de două ore pentru masă sau bar. La cazare, sosirea este la 15:00 și plecarea la 11:00, ora României. Personalul poate ajusta orele.
4. În [Rezervări](http://127.0.0.1:5178/servire#rezervari), **De confirmat** reunește toate datele. Administratorul sau angajatul aflat în tură alege o masă, un loc la bar sau o cameră cu capacitate suficientă și disponibilitate pentru întregul interval. Cererea blochează punctul doar după confirmare. Oaspetele vede decizia în același browser. Nu se trimit e-mailuri sau SMS-uri.
5. **Sosire** deschide vizita în perioada rezervată. Planul distinge între liber, rezervat acum și ocupat. O linie portocalie punctată indică o rezervare viitoare în următoarele 24 de ore. Ocuparea numără persoanele din vizite active. La închiderea vizitei se încheie și rezervarea.

## O tură în aplicație

1. În **Echipă**, ospătarul începe tura. În **Planul locației**, personalul deschide o vizită pentru oaspeții fără rezervare, ajustează numărul de persoane și comunică PIN-ul. QR-ul rămâne același la fiecare vizită. Scanarea singură permite citirea meniului și solicitarea personalului.
2. În **Stații și opțiuni**, administratorul alege barul sau bucătăria și opțiunile tarifate pentru fiecare produs. În **Gestiune** definește ingredientele, introduce recepțiile și leagă rețetele de produse. Consumurile fără stoc suficient devin vizibile ca deficit.
3. Din QR, oaspetele alege **Comandă**, introduce PIN-ul și poate trimite produsele proprii sau întregul coș comun. **Bucătărie și bar** afișează produsele pe stații și urmărește pregătirea și servirea.
4. În **Note de plată**, personalul înregistrează sume parțiale, împarte nota și separă bacșișul. După servire, încasare și rezolvarea cererilor închide vizita din plan. Înregistrarea manuală a plății nu procesează carduri.
5. În **Clienți**, istoricul conturilor și preferințele sunt separate pe local. Se acordă un punct la 10 lei cumulați din comenzi proprii în vizite închise. Folosirea punctelor se înregistrează manual. **Rapoarte** calculează încasări, timpi, marjă după ingrediente și rezultate pe ospătar.
6. În **Integrări**, administratorul importă livrări din JSON sau le introduce manual la un punct liber. Poate exporta zilnic notele închise pentru POS și sumele pe cameră pentru PMS. [TD-10](technical-debt/10-integrari-live.md) descrie conexiunile care cer furnizori externi.

## Ce poate face fiecare

| Rol | Acces |
| --- | --- |
| Anonim | Citește meniul, caută inclusiv fără diacritice și filtrează după categorie. Poate solicita o rezervare, cere servire prin QR și comanda cu PIN. |
| Client autentificat | Poate asocia contului vizita, comenzile proprii și punctele de fidelitate. |
| Angajat · ospătar | Gestionează solicitări. În tură operează rezervări, vizite, repartizări, produse la stații și încasări. |
| Administrator · proprietar | Are acces la operațiunile echipei, catalog, personal, configurarea planului și stațiilor, gestiune, clienți, rapoarte și integrări. |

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

În CLI 3.6, `db push` fără `--remote` vizează baza locală. Aplică toate migrările în ordine, inclusiv [notificările](supabase/migrations/20261215162000_alerts.sql). Expune prin API doar schema `public`. Pentru proiectul existent migrat în SQL Editor, reconciliază istoricul CLI înainte de primul push.

1. Copiază [.env.example](.env.example) în `.env.local` și completează `VITE_SUPABASE_URL` și `VITE_SUPABASE_PUBLISHABLE_KEY` cu valorile din proiect. Folosește [cheia publicabilă](https://supabase.com/docs/guides/api/api-keys) cu prefixul `sb_publishable_`. Orice valoare `VITE_*` folosită de interfață poate fi citită în browser.
2. Configurează în Supabase Auth [adresa aplicației și redirecționările permise](https://supabase.com/docs/guides/auth/redirect-urls). Dacă proiectul cere confirmare, deschide linkul primit prin e-mail înainte de autentificare.
3. Rulează `npm run dev` pentru a folosi proiectul găzduit în dezvoltare. `npm run local` selectează întotdeauna instanța Docker.
4. `npm run build` verifică TypeScript și generează `dist/`. Serverul trebuie să servească `index.html` pentru `/admin`, `/servire` și `/m/<slug>`. Permite în Auth întoarcerea la aceste rute pe domeniul aplicației. Pentru confirmări trimise în afara echipei configurează [SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## Contribuții

Consultă [arhitectura](ARCHITECTURE.md), [brandbook-ul](brand/index.html), [ghidul vizual al interfeței](DESIGN.md) și [instrucțiunile de lucru](AGENTS.md). [Datoria tehnică](technical-debt/README.md) păstrează sarcinile de inginerie și automatizare.

După o schimbare a schemei, pornește `npm run local` pentru aplicarea migrărilor și rulează `npm run db:types` într-un al doilea terminal. Include [contractul TypeScript](src/shared/api/database.types.ts) în aceeași schimbare cu migrarea. Verifică-l fără rescriere cu `npm run db:types:check`. Ambele comenzi citesc schema `public` din instanța locală. Buildul folosește contractul din depozit și nu necesită Docker.

## Proveniența codului

[Codul publicat inițial](https://github.com/brtechscloud/qr-menu/tree/16ebae7f8267516426f8e0ea8e63ea2d5dbf02eb) păstrează [licența MIT](LICENSE.upstream).
