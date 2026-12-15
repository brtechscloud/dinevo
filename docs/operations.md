# Operare locală · dinevo.ro

[Prezentarea proiectului](../README.md) · [Arhitectură](../ARCHITECTURE.md) · [Ghid vizual](../DESIGN.md) · [Datorie tehnică](../technical-debt/README.md)

## Pornire locală

Ai nevoie de Node.js 24, npm și Docker configurat pentru containere Linux. Pornește Docker, apoi rulează comenzile din rădăcina depozitului.

```sh
npm ci
npm run local
```

[Meniu demonstrativ](http://127.0.0.1:5178/m/miez) · [Administrare](http://127.0.0.1:5178/admin) · [Cont și servire](http://127.0.0.1:5178/servire)

La prima pornire, [scriptul local](../scripts/start-local.mjs) descarcă imaginile Docker necesare. Apoi pornește Supabase, aplică migrările restante și transmite către Vite adresa API și cheia publicabilă. Poți lucra fără cont Supabase extern și fără fișier `.env`.

**Pentru oprire**, apasă Ctrl+C în terminalul aplicației și rulează `npm run stop` pentru containere. Datele locale se păstrează.

> [!IMPORTANT]
> Folosește o rețea de încredere și date fictive. În [configurația locală](../supabase/config.jsonc), confirmarea prin e-mail este dezactivată. Docker Desktop poate publica porturile pentru Auth și REST (`45321`) și PostgreSQL (`45322`) pe toate interfețele, chiar dacă previzualizarea pe telefon este oprită.

## Încearcă meniul în două ferestre

1. În `/admin`, creează un cont cu numele localului, o adresă de e-mail și o parolă de cel puțin 10 caractere. Pornești cu o copie a meniului fictiv Miez, cu trei categorii și opt produse.
2. În dreptul locației, alege „Meniu”. Deschide linkul „Vezi meniul” într-o fereastră privată. Caută „Cappuccino” sau alege categoria „Cafea”. Prețul inițial este 16 lei.
3. În administrare, schimbă prețul la 17,50 lei și salvează. Reîncarcă pagina clientului. Noul preț apare la aceeași adresă. Exemplul public `/m/miez` rămâne la 16 lei.
4. În „Cod QR”, copiază adresa sau descarcă fișierul SVG. Pentru tipar, generează codul de pe domeniul stabil al meniului. Adresele locale servesc doar la testare.

### Două file editează același meniu

1. Deschide `/admin` în două file ale aceluiași cont și alege aceeași locație și intră în editorul aceluiași produs în ambele.
2. În prima filă, schimbă prețul și salvează. În a doua, schimbă doar descrierea și apasă „Salvează modificările”.
3. A doua filă afișează prețul salvat în prima și păstrează descrierea scrisă de tine. Alege „Actualizează formularul”. Verifică datele și salvează din nou. Dacă ai editat același câmp în ambele file, decide ce valoare păstrezi înainte să salvezi.
4. Reîncarcă linkul meniului în fereastra privată. Clientul vede prețul nou și descrierea actualizată.

Versiunea este comună meniului. Poți primi avertismentul și după o modificare la alt produs. Dacă se întrerupe conexiunea, folosește „Reîncearcă citirea” sau „Reîncarcă lista”. Ambele verifică ce există pe server fără a retrimite salvarea. Textul nesalvat se păstrează cât timp formularul rămâne deschis.

### Telefon în rețeaua locală

Cu serverul oprit, rulează `npm run local -- <IP_PRIVAT>`, înlocuind argumentul cu adresa IPv4 privată a calculatorului. Linkurile și codurile QR pentru oaspeți vor folosi portul `5179`. Repornește comanda după schimbări în sursele interfeței.

Modul de previzualizare pe telefon servește un build static și permite operațiile anonime pentru meniu, imagini, rezervări și comenzi. Administrarea, înscrierea și aplicația echipei folosesc originea completă de pe portul `5178`. Pentru o invitație locală, folosește un alt profil de browser pe aceeași mașină.

## Organizație și locații

Din **Administrare**, poți redenumi organizația, adăuga locații și configura numele, adresa și ecranul de pornire pentru fiecare. Prima locație păstrează meniul inițial. Cele adăugate au un catalog gol. În **Meniu → Categorii**, adaugă prima categorie înainte de a crea produse.

- **Deschide aplicația** trimite la `/servire/<slug>`. Linkul este permanent și necesită acces la locație. O secțiune explicită, precum `#comenzi`, are prioritate față de ecranul implicit.
- **Echipă → Creează invitație** generează acces de unică folosință pentru un ospătar, valabil 15 minute. Copiază linkul sau codul, distribuie prin telefon, WhatsApp, Telegram ori e-mail sau revocă invitația. Destinatarul vede locația, se autentifică sau creează un cont, apoi acceptă explicit. Aplicația nu trimite automat un mesaj.
- **Spațiul echipei** permite selectarea locațiilor la care ai acces. Tura, solicitările, vizitele și rezervările țin de locația aleasă.

## Ce poate face fiecare

| Rol | Acces |
| --- | --- |
| Anonim | Citește meniul, caută inclusiv fără diacritice și filtrează după categorie. Poate solicita o rezervare, cere servire prin QR și comanda cu PIN. |
| Client autentificat | Poate asocia contului vizita, comenzile proprii și punctele de fidelitate. |
| Angajat · ospătar | Gestionează solicitări. În tură operează rezervări, vizite, repartizări, produse la stații și încasări. |
| Administrator · proprietar | Are acces la operațiunile echipei, catalog, personal, configurarea planului și stațiilor, gestiune, clienți, rapoarte și integrări. |

Același cont poate administra un local și lucra în echipa altuia. Revocarea accesului unui ospătar mută solicitările sale active înapoi în coadă.

În editorul de produse poți schimba numele, descrierea, cantitatea, prețul, fotografia și disponibilitatea. Prețurile acceptate sunt între 0,01 și 9.999,99 lei, stocate în bani întregi. Poți șterge o categorie după ce ai mutat sau șters toate produsele din ea.

Meniurile publice pot fi enumerate prin API. Adresa unui meniu identifică locația, fără a da drept de editare. Coloana `owner_id` rămâne privată. Miez este un exemplu fără proprietar.

## Plan și rezervări

În aceeași locație, restaurantul și pensiunea pot avea fiecare un parter propriu. Spațiul și nivelul stabilesc unde apare punctul pe plan. Zona de servire grupează punctele în lista de lucru.

1. În [Planul locației](http://127.0.0.1:5178/servire#sala), administratorul alege **Creează planul** sau **Editează planul**. Definește dimensiunile în metri, modifică forma prin colțuri, desenează pereții între două puncte și adaugă uși pe laturi. O ușă are lățime, poziție și sens de deschidere.
2. În **De așezat**, trage punctul pe plan sau apasă pe el pentru o poziție liberă. Apoi trage-l în poziția dorită. Săgețile mută punctul cu 10 cm, iar Shift cu săgeți îl mută cu 50 cm. Pentru transfer între niveluri folosește **Scoate din plan**, schimbă nivelul și reașază punctul. **Salvează planul** aplică modificările tuturor nivelurilor. Detaliile și QR-ul punctului se păstrează separat.
3. În **Repere** adaugă plajă, apă, piscină, terasă, stradă sau grădină. Poți muta, roti și redimensiona fiecare reper, inclusiv în exteriorul clădirii. Aceste elemente nu se rezervă. Pentru o terasă cu mese, creează un spațiu cu nivel și puncte proprii.
4. În meniul general, alege **Solicită o rezervare**. Completează tipul, spațiul, grupul și perioada. Intervalul inițial la masă sau bar este de două ore. La cazare, sosirea este la 15:00 și plecarea la 11:00, ora României.
5. În **Vezi locurile**, selectează nivelul și treci între plan și listă. Verifică disponibilitatea, capacitatea și fotografiile. Poți continua cu un loc preferat sau poți lăsa alegerea personalului. Fără plan, punctele rămân accesibile în listă.
6. În **Rezervări**, personalul verifică cererea pentru întregul interval. O preferință poate fi confirmată sau poate primi o alternativă. În **Rezervările mele**, în același browser, oaspetele poate accepta sau refuza propunerea. Doar confirmarea ocupă intervalul. Dacă oaspetele refuză, cererea rămâne în așteptare. Locul agreat cu oaspetele rămâne fix la editările ulterioare.
7. **Sosire** deschide vizita în perioada rezervată. Planul distinge locurile libere, rezervate și ocupate. Numărul de persoane ocupante provine din vizitele active. La închiderea vizitei se încheie și rezervarea.

## Fotografii

În editorul de produs sau de punct folosește **Fă o poză** pe un dispozitiv compatibil ori selectează fișiere. Verifică previzualizarea, alege coperta galeriei și salvează formularul. Un produs are o fotografie încărcată, iar o masă, un loc la bar sau o cameră acceptă până la opt. După ștergerea fotografiei de produs, adresa HTTPS sau fotografia demonstrativă păstrată poate redeveni vizibilă.

Sunt acceptate JPEG, PNG, WebP, HEIC, HEIF și AVIF, în limita formatelor pe care browserul le poate decoda. Dimensiunea maximă este de 20 MiB și 64 de megapixeli per fișier. Browserul trimite două copii JPEG, cu latura maximă de 1440 px și 224 px. Imaginile salvate sunt publice.

## Gestiune și facturi

- În **Ingrediente → Corectează stocul**, introdu soldul numărat și motivul. Pentru o recepție manuală, înregistrează comanda în **Aprovizionare** și confirmă primirea.
- În **Facturi → Încarcă factura**, alege un fișier UTF-8 în lei, de cel mult 2 MiB și 100 de linii. [Exemplul CSV](examples/reception.csv) folosește separatorul punct și virgulă. Sunt acceptate și virgula sau tabul. Coloanele sunt `furnizor`, `numar`, `data` (AAAA-LL-ZZ), `ingredient`, `unitate`, `cantitate`, `pret_unitar` fără TVA și opțional `moneda` (RON).
- Pentru RO e-Factura încarcă un XML UBL `Invoice` în RON, tip 380, sau un ZIP de cel mult 10 MiB cu o singură factură. [Exemplul XML minimal](examples/reception.xml) este pentru o locație fără firmă. Se folosește valoarea netă a liniei, iar în lipsa ei prețul raportat la cantitatea de bază. PDF-urile, fotografiile și notele de credit nu sunt acceptate.
- Gramele și mililitrii se convertesc în kg și litri. Pentru ambalaje, verifică raportul dintre cantitate și prețul pe unitate. Un ingredient nou creat în previzualizare rămâne în gestiune cu stoc zero dacă anulezi recepția.
- La o locație fără firmă confirmă direct recepția cu o singură linie per ingredient. Istoricul acestor recepții rămâne disponibil și după asocierea firmei.
- În **Rețete**, alocă ingredientele per porție și activează **Verifică automat stocul**. Dacă un ingredient e insuficient, produsul apare epuizat. Actualizarea meniului public are loc la revenirea în filă sau în aproximativ 15 secunde. Debifarea manuală are prioritate. Fără rețetă, disponibilitatea rămâne manuală. Un produs gestionat manual cu rețetă poate înregistra deficit.

### O singură factură pentru mai multe puncte de lucru

1. În **Locații → Firme → Adaugă firmă**, introdu denumirea și CIF-ul, apoi bifează locațiile. Folosește CIF-ul fictiv `12345678` pentru [factura demonstrativă](examples/spv-invoice.xml). Fiecare locație aparține unei singure firme. CIF-ul rămâne fix după salvare.
2. Din **Gestiune → Facturi**, încarcă factura o singură dată. Pentru XML și ZIP, CIF-ul cumpărătorului trebuie să corespundă firmei. Un CSV se înregistrează pe firma locației. O factură deja repartizată nu se mai importă la a doua locație.
3. Implicit, toate articolele merg la locația curentă. Poți muta toate liniile, schimba destinația unui articol sau folosi **Împarte**. Din cei 2 l de lapte alocă 1,2 l primei locații, apoi apasă **Pune restul** pentru cealaltă. Confirmă repartizarea. Operația creează livrări, fără intrări în stoc.
4. La prima locație confirmă 1 l de lapte și 0,5 kg de cafea. Rămân de primit 0,2 l. Deschide gestiunea celeilalte locații și confirmă 0,8 l. Asociază fiecare articol cu un ingredient local în aceeași unitate. Lasă cantitatea goală dacă tot articolul sosește mai târziu.
5. Revino la prima locație pentru diferență. Detaliile fiecărei livrări arată alocarea și recepțiile succesive. Administratorul operează numai în gestiunea locației deschise. Ospătarul nu are acces la facturi. Repartizarea salvată nu se poate muta ulterior între locații.

### Conectarea la SPV

Importul din fișier funcționează fără acces ANAF. Conectorul pentru facturi primite este opțional și rulează prin `npm run local`, numai la `http://127.0.0.1:5178`. Nu se include în site-ul static sau în previzualizarea de pe telefon.

1. Verifică [înregistrarea OAuth la ANAF](https://static.anaf.ro/static/10/Anaf/Informatii_R/API/Oauth_procedura_inregistrare_aplicatii_portal_ANAF.pdf) și [apelurile RO e-Factura](https://mfinante.gov.ro/static/10/eFactura/prezentare%20apeluri%20API%20E-factura.pdf). Conectorul folosește adresa de revenire `https://127.0.0.1:5180/api/spv/callback`. Acceptarea adresei și autorizarea efectivă rămân de verificat cu o aplicație înregistrată.
2. Configurează în mediul procesului sau în `.env.local` variabilele `ANAF_CLIENT_ID`, `ANAF_CLIENT_SECRET`, `ANAF_ENVIRONMENT=test`, `ANAF_TLS_CERT` și `ANAF_TLS_KEY`. Ultimele două sunt căi absolute către certificatul HTTPS local pentru `127.0.0.1` și cheia sa, în afara proiectului. Certificatul trebuie să fie acceptat de browser. Nu folosi cheia certificatului calificat ca fișier TLS al serverului. Evită prefixul `VITE_` pentru toate valorile ANAF.
3. Repornește aplicația. În **Gestiune → Facturi**, verifică firma, alege **Conectează SPV** și autorizează accesul pentru CIF-ul asociat. Sesiunea folosește certificatul calificat la ANAF. O conexiune este comună locațiilor aceleiași firme din sesiunea curentă. Expiră după cel mult opt ore și se pierde la repornire.
4. Alege 1, 7, 30 sau 60 de zile și apasă **Citește mesajele SPV**. Restrânge intervalul dacă depășești 500 de mesaje. În mediul de test poți doar previzualiza. Modul `ANAF_ENVIRONMENT=prod` permite repartizarea după descărcare. Este necesar accesul procesului la containerul PostgreSQL local pentru semnarea identificatorului descărcării.

Conectorul nu emite facturi, nu verifică semnătura fiscală și nu arhivează documente. **Deconectează** elimină conexiunea locală a firmei din sesiunea curentă.

## O tură în aplicație

1. În **Echipă**, ospătarul începe tura. În **Planul locației** deschide o vizită, ajustează numărul de persoane și comunică PIN-ul. În **Stații și opțiuni**, administratorul alege destinația și opțiunile tarifate pentru fiecare produs.
2. Din QR-ul punctului, **Cheamă personalul** deschide o cerere independentă de coș. Personalul alege **Preia**, apoi **Încheie**.
3. Cu **Comandă produsul**, oaspetele introduce PIN-ul, alege cantitatea și opțiunile și verifică produsele proprii sau coșul comun. **Confirmă și trimite** creează o cerere de comandă.
4. În **Comenzi de confirmat**, angajatul acceptă sau refuză motivat. Oaspetele vede decizia în **Comenzi și notă**. La acceptare, produsele intră în **Bucătărie și bar**, stocul scade conform rețetei și nota include suma. Livrările deja confirmate, importate separat, intră direct în pregătire.
5. În **Note de plată**, personalul înregistrează sume parțiale, împarte nota și separă bacșișul. După servire, încasare și rezolvarea cererilor închide vizita din plan. Înregistrarea manuală a plății nu procesează carduri.
6. În **Clienți**, istoricul conturilor și preferințele sunt separate pe local. Se acordă un punct la 10 lei cumulați din comenzi proprii în vizite închise. Folosirea punctelor se înregistrează manual. **Rapoarte** calculează încasări, timpi, marjă după ingrediente și rezultate pe ospătar.
7. În **Integrări**, administratorul importă livrări din JSON sau le introduce manual la un punct liber. Poate exporta zilnic notele închise pentru POS și sumele pe cameră pentru PMS. [TD-10](../technical-debt/10-integrari-live.md) descrie conexiunile care cer furnizori externi.

## Configurare pentru un proiect Supabase separat

Folosește un proiect dedicat cu migrările din [supabase/migrations](../supabase/migrations) aplicate în ordine. Dacă proiectul are deja modificări manuale, reconciliază istoricul înainte de sincronizare. Expune doar schema `public` prin PostgREST.

1. Copiază [.env.example](../.env.example) în `.env.local` și completează `VITE_SUPABASE_URL` și `VITE_SUPABASE_PUBLISHABLE_KEY` cu adresa proiectului și cheia publicabilă. Toate valorile `VITE_*` folosite de interfață sunt vizibile în browser.
2. Configurează adresa aplicației, redirecționările Auth și, dacă este cazul, livrarea mesajelor de confirmare.
3. Pentru dezvoltare cu acel proiect folosește `npm run dev`. Comanda `npm run local` selectează întotdeauna instanța Docker.
4. Pentru găzduire statică rulează `npm run build` și configurează întoarcerea la `index.html` pentru `/admin`, `/admin/<slug>`, `/servire`, `/servire/<slug>` și `/m/<slug>`.
