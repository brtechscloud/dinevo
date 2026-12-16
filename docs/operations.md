# Operare locală · dinevo.ro

[Prezentarea proiectului](../README.md) · [Arhitectură](../ARCHITECTURE.md) · [Ghid vizual](../DESIGN.md) · [Datorie tehnică](../technical-debt/README.md)

## Pornire locală

Ai nevoie de Node.js 24, npm și Docker Engine 28+ configurat pentru containere Linux. Pornește Docker, apoi rulează comenzile din rădăcina depozitului.

```sh
npm ci
npm run local
```

[Meniu demonstrativ](http://127.0.0.1:5178/m/miez) · [Administrare](http://127.0.0.1:5178/admin) · [Cont și servire](http://127.0.0.1:5178/servire)

La prima pornire, [scriptul local](../scripts/start-local.mjs) descarcă imaginile Docker necesare. Apoi pornește Supabase, aplică migrările restante și transmite către Vite adresa API și cheia publicabilă. Poți lucra fără cont Supabase extern și fără fișier `.env`.

**Pentru oprire**, apasă Ctrl+C în terminalul aplicației și rulează `npm run stop` pentru containere. Datele locale se păstrează.

[Pornirea prin npm](../scripts/loopback/start.mjs) leagă API-ul de `127.0.0.1:45321`, PostgreSQL de `127.0.0.1:45322` și interfața Mailpit de `127.0.0.1:45324`. Porturile SMTP și POP3 nu sunt publicate pe gazdă. La prima rulare după actualizare, scriptul repornește containerele dacă lipsește Mailpit sau porturile publicate diferă. Volumul bazei rămâne pe disc. Dacă adresele efective diferă, scriptul oprește serviciile proiectului. Verifică prin `docker port supabase_kong_qr-menu`, `docker port supabase_db_qr-menu` și `docker port supabase_inbucket_qr-menu`.

Folosește un context Docker local. Pe Windows, scriptul compilează un adaptor temporar cu `csc.exe` din .NET Framework 4.x. Pe Linux și macOS folosește `sh`. Adaptorul este activ doar pentru pornirea Supabase. Comanda directă `supabase start` ocolește această protecție.

Folosește date fictive. În [configurația locală](../supabase/config.jsonc), confirmarea prin e-mail este dezactivată.

## Resetarea parolei

1. În [Servire](http://127.0.0.1:5178/servire), alege „Am uitat parola”. În [Administrare](http://127.0.0.1:5178/admin), alege întâi „Intră în cont”.
2. Introdu adresa unui cont fictiv existent și apasă „Trimite linkul”. Mesajul afișat este același și pentru o adresă necunoscută.
3. Deschide ultimul mesaj „Reset your password” din [Mailpit](http://127.0.0.1:45324). Mesajele locale rămân pe calculator. Linkul este de unică folosință.
4. Verifică adresa afișată. Scrie de două ori parola nouă, de minimum 10 caractere. Apasă „Salvează parola”, apoi „Intră în cont”.

Sesiunea de recuperare există doar în memoria filei care a deschis linkul. Dacă închizi fila sau reîncarci formularul înainte de salvare, cere alt link.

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
| Angajat | Rolul și permisiunile din locația selectată stabilesc ecranele și acțiunile disponibile. Începe tura din **Echipă** când activitatea o cere. |
| Proprietar | Administrează organizația și accesul la fiecare locație. Poate configura rolurile echipei și poate opera gestiunea, rapoartele și integrările. |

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

- În **Ingrediente → Modifică pragul**, setează cantitatea minimă pentru aprovizionare. Pentru ajustări de cantitate folosește **Inventar fizic**. Pentru o recepție manuală, înregistrează comanda în **Aprovizionare** și confirmă primirea.
- În **Facturi → Încarcă factura**, alege un fișier UTF-8 în lei, de cel mult 2 MiB și 100 de linii. [Exemplul CSV](examples/reception.csv) folosește separatorul punct și virgulă. Sunt acceptate și virgula sau tabul. Coloanele sunt `furnizor`, `numar`, `data` (AAAA-LL-ZZ), `ingredient`, `unitate`, `cantitate`, `pret_unitar` fără TVA și opțional `moneda` (RON).
- Pentru RO e-Factura încarcă un XML UBL `Invoice` în RON, tip 380, sau un ZIP de cel mult 10 MiB cu o singură factură. [Exemplul XML minimal](examples/reception.xml) este pentru o locație fără firmă. Se folosește valoarea netă a liniei, iar în lipsa ei prețul raportat la cantitatea de bază. PDF-urile, fotografiile și notele de credit nu sunt acceptate.
- Gramele și mililitrii se convertesc în kg și litri. Pentru ambalaje, verifică raportul dintre cantitate și prețul pe unitate. Un ingredient nou creat în previzualizare rămâne în gestiune cu stoc zero dacă anulezi recepția.
- La o locație fără firmă confirmă direct recepția cu o singură linie per ingredient. Istoricul acestor recepții rămâne disponibil și după asocierea firmei.
- În **Rețete**, alocă ingredientele per porție și activează **Verifică automat stocul**. Dacă un ingredient e insuficient, produsul apare epuizat. Actualizarea meniului public are loc la revenirea în filă sau în aproximativ 15 secunde. Debifarea manuală are prioritate. Fără rețetă, disponibilitatea rămâne manuală. La acceptare, toate rețetele cer stoc utilizabil pentru întreaga comandă, inclusiv în modul manual.

### Loturi, expirări și inventar fizic

1. În **Gestiune → Facturi**, alege gestiunea de destinație la recepție. Copiază codul și data expirării de pe ambalaj. Pentru loturi diferite ale aceluiași articol, confirmă separat cantitățile primite. Lasă datele necunoscute necompletate.
2. În **Gestiune → Loturi**, caută după ingredient, cod, furnizor sau document. Alege gestiunea și termenul, ori completează **Expiră până la**. Filtrul de două zile include ziua curentă. Bifează **Include loturile fără stoc** pentru a verifica un retur sau un consum care a închis lotul.
3. Deschide **Istoric**. Verifică sursa, soldurile pe gestiuni și autorul fiecărei operațiuni. Dacă două recepții au același cod de lot, identifică intrarea după NIR și ID-ul scurt afișat și în transferuri. Dacă lotul s-a împărțit între locații, poți vedea soldurile din locațiile în care ai acces la stoc. Pentru costuri ai nevoie de permisiunea corespunzătoare.
4. În **Transferuri**, alege lotul exact sau lasă selecția automată. FEFO folosește mai întâi lotul cu termenul cel mai apropiat. La egalitate are prioritate data recepției, iar loturile fără termen cunoscut sunt ultimele. Verifică fizic marfa fără termen. Lotul rămâne utilizabil inclusiv în ziua expirării, după ora României. Marfa expirată rămâne în evidență până la scoaterea din stoc.
5. Pentru o pierdere, apasă **Pierdere** pe rândul lotului. Introdu cantitatea și motivul, verifică soldul rezultat și confirmă. Pentru o restituire către furnizor, folosește returul de pe NIR-ul inițial.
6. Pentru o numărătoare, deschide **Ingrediente → Inventar fizic** sau **Inventar** pe lot. Selectează gestiunea, introdu cantitățile măsurate și motivul. Zero înseamnă că nu ai găsit stoc. O linie goală rămâne neschimbată. **Adaugă lot găsit** înregistrează marfa fără sold cunoscut. Verifică diferențele și confirmă cel mult 100 de linii odată.
7. Dacă a intervenit o mișcare, apasă **Recitește stocul și mișcările**. Verifică din nou cantitatea fizică, acceptă stocul recitit și refă previzualizarea. Dacă lipsește doar răspunsul la confirmare, folosește **Reîncearcă aceeași cerere**.

**Disponibil pentru servire** include numai stocul neexpirat din bucătărie și bar. Marfa din depozitul central sau în tranzit devine utilizabilă după primirea într-o gestiune de servire. [Rezultatele verificărilor și limitele](trasabilitate-loturi.md) explică și soldurile migrate.

### O singură factură pentru mai multe puncte de lucru

1. În **Locații → Firme → Adaugă firmă**, introdu denumirea și CIF-ul, apoi bifează locațiile. Folosește CIF-ul fictiv `12345678` pentru [factura demonstrativă](examples/spv-invoice.xml). Fiecare locație aparține unei singure firme. CIF-ul rămâne fix după salvare.
2. Din **Gestiune → Facturi**, încarcă factura o singură dată. Pentru XML și ZIP, CIF-ul cumpărătorului trebuie să corespundă firmei. Un CSV se înregistrează pe firma locației. O factură deja repartizată nu se mai importă la a doua locație.
3. Implicit, toate articolele merg la locația curentă. Poți muta toate liniile, schimba destinația unui articol sau folosi **Împarte**. Din cei 2 l de lapte alocă 1,2 l primei locații, apoi apasă **Pune restul** pentru cealaltă. Confirmă repartizarea. Operația creează livrări, fără intrări în stoc.
4. La prima locație confirmă 1 l de lapte și 0,5 kg de cafea. Rămân de primit 0,2 l. Deschide gestiunea celeilalte locații și confirmă 0,8 l. Asociază fiecare articol cu un ingredient local în aceeași unitate. Lasă cantitatea goală dacă tot articolul sosește mai târziu.
5. Revino la prima locație pentru diferență. Detaliile fiecărei livrări arată alocarea și recepțiile succesive. Operațiile cer permisiunea corespunzătoare în locația deschisă. Pentru cantitățile încă nelivrate, folosește **Transferă restul**.

### Conectarea la SPV

Importul din fișier funcționează fără acces ANAF. Conectorul pentru facturi primite este opțional și rulează prin `npm run local`, numai la `http://127.0.0.1:5178`. Nu se include în site-ul static sau în previzualizarea de pe telefon.

1. Verifică [înregistrarea OAuth la ANAF](https://static.anaf.ro/static/10/Anaf/Informatii_R/API/Oauth_procedura_inregistrare_aplicatii_portal_ANAF.pdf) și [apelurile RO e-Factura](https://mfinante.gov.ro/static/10/eFactura/prezentare%20apeluri%20API%20E-factura.pdf). Conectorul folosește adresa de revenire `https://127.0.0.1:5180/api/spv/callback`. Acceptarea adresei și autorizarea efectivă rămân de verificat cu o aplicație înregistrată.
2. Configurează în mediul procesului sau în `.env.local` variabilele `ANAF_CLIENT_ID`, `ANAF_CLIENT_SECRET`, `ANAF_ENVIRONMENT=test`, `ANAF_TLS_CERT` și `ANAF_TLS_KEY`. Ultimele două sunt căi absolute către certificatul HTTPS local pentru `127.0.0.1` și cheia sa, în afara proiectului. Certificatul trebuie să fie acceptat de browser. Nu folosi cheia certificatului calificat ca fișier TLS al serverului. Evită prefixul `VITE_` pentru toate valorile ANAF.
3. Repornește aplicația. În **Gestiune → Facturi**, verifică firma, alege **Conectează SPV** și autorizează accesul pentru CIF-ul asociat. Sesiunea folosește certificatul calificat la ANAF. O conexiune este comună locațiilor aceleiași firme din sesiunea curentă. Expiră după cel mult opt ore și se pierde la repornire.
4. Alege 1, 7, 30 sau 60 de zile și apasă **Citește mesajele SPV**. Restrânge intervalul dacă depășești 500 de mesaje. În mediul de test poți doar previzualiza. Modul `ANAF_ENVIRONMENT=prod` permite repartizarea după descărcare. Este necesar accesul procesului la containerul PostgreSQL local pentru semnarea identificatorului descărcării.

Conectorul nu emite facturi, nu verifică semnătura fiscală și nu arhivează documente. **Deconectează** elimină conexiunea locală a firmei din sesiunea curentă.

## Gestiune pentru mai multe locații

Folosește două locații ale aceleiași firme și date fictive. Alege locația din spațiul echipei înainte de fiecare operație. [Inventarul scenariilor](gestiune-multilocatie.md) descrie rezultatele urmărite.

### 1. Recepție și diferențe

1. În **Gestiune → Facturi**, repartizează o factură cu 1,2 l de lapte la prima locație și restul la a doua. Deschide locația destinatară și apasă **Recepționează**.
2. Verifică ingredientul local, data și cantitatea primită acum. Introdu 1 l, completează opțional lotul și expirarea, apoi confirmă. Lasă necompletate articolele care sosesc ulterior. Numai cantitatea confirmată intră în stoc.
3. În detaliile livrării, deschide **Vezi nota** și alege **Tipărește nota** pentru NIR-ul recepției. Pentru cei 0,2 l lipsă, alege **Diferență**, selectează tipul și justifică diferența. **Închide restul** închide întreaga cantitate rămasă, cu motiv.
4. Dacă restul trebuie livrat în altă locație a firmei, folosește **Transferă restul**, alege destinația și cantitatea. Cantitățile deja primite rămân la locația inițială.
5. Pentru marfa returnată, alege **Retur** lângă NIR și introdu cantitatea și motivul. Returul este limitat de cantitatea primită, nereturnată și disponibilă în stoc. Pentru documentul de corecție, proprietarul cu acces financiar alege **Storno**, introduce referința, liniile și valoarea netă. Pentru precompletare se poate încărca un XML UBL 381 în RON sau o arhivă ZIP. [Exemplul storno](examples/credit-note.xml) aferent [facturii fictive](examples/spv-invoice.xml) corectează 200 ml de lapte cu 1,70 lei fără TVA. Verifică furnizorul, factura, liniile și suma înainte de confirmare. Storno înregistrează corecția financiară, iar returul scade stocul separat. Nu se preiau automat note de credit din SPV.

### 2. Transferuri între gestiuni

1. În **Transferuri**, verifică **Stoc pe gestiuni**. Cu acces la stoc și o firmă asociată locației, poți crea un depozit central. Transferurile între bucătărie și bar funcționează și fără el.
2. În **Transfer nou**, alege sursa, destinația și ingredientul. De exemplu, expediază 0,5 kg de cafea din depozit la bar. Ingredientul trebuie să existe la destinație cu același nume și aceeași unitate. Apasă **Expediază transferul**.
3. Expedierea scade stocul sursei. În locația destinatară, alege **Confirmă primirea** pentru intrarea în stoc. **Refuză** cere motiv și returnează cantitatea sursei. Un transfer primit poate fi stornat cu motiv dacă ai acces la ambele locații și există suficient stoc din fiecare lot primit la destinație.
4. În **Istoric transferuri**, identifică referința comună și deschide **Jurnal** pentru stare, dată și responsabil. Lista include toate transferurile în tranzit și ultimele 200 încheiate. Dacă lipsește confirmarea expedierii, reîncearcă aceeași cerere din formular. Transferurile între locații sunt limitate la aceeași firmă.

### 3. Roluri și permisiuni

1. În **Echipă**, deschide editarea accesului unui membru. Alege rolul locației și, dacă este necesar, **Personalizează permisiunile**. Salvează și repetă în a doua locație cu același cont.
2. Proprietarul poate modifica și **Roluri și permisiuni**. Schimbarea rolului afectează membrii care moștenesc permisiunile lui. Rolurile sunt administrator, manager, gestionar, bucătar, barman, ospătar și recepționer.
3. Pentru o probă, acordă permisiunea de recepție într-o locație și retrage accesul la costuri. Verifică facturile și NIR-ul din contul membrului. Costurile și datele financiare au permisiuni separate. Un membru cu drept de administrare a echipei poate acorda doar drepturi pe care le deține, în limitele rolului său.

### 4. Aprovizionare

1. În **Gestiune → Aprovizionare → Furnizori**, adaugă denumirea, contactul, e-mailul, condițiile și ingredientele furnizate. Poți dezactiva un furnizor din editor.
2. Consultă **Necesar sugerat**. Calculul adaugă la prag consumul estimat pentru 7 zile din consumul înregistrat în ultimele 30 de zile și scade stocul utilizabil și livrările deschise. Evidența veche neclasificată nu intră în calcul.
3. Alege **Selectează** sau adaugă manual ingredientul. Alege furnizorul și data, ajustează cantitățile, apoi folosește **Verifică comanda → Aprobă și creează comanda**. Prețurile sunt opționale și cer acces la costuri.
4. Din **Document**, poți tipări comanda sau deschide clientul de e-mail cu textul pregătit. Trimiterea se face explicit în clientul de e-mail. După importul facturii, asociaz-o comenzii înainte de prima recepție și confirmă marfa în **Facturi**.
5. În **Istoric prețuri**, urmărește prețul pe ingredient și furnizor, data și motivul. O creștere față de prețul anterior comparabil este semnalată în lei. Istoricul necesită acces la costuri.

### 5. Centralizator

1. Deschide **Centralizator** cu un cont care are acces la rapoarte. Alege firma și perioada de 1, 7, 30 sau 90 de zile. Compară locațiile pe același interval.
2. Deschide o locație pentru stoc pe gestiuni, consum și pierderi. Gestionarul cu acces la stoc poate înregistra pierderea și din **Gestiune → Ingrediente → Înregistrează pierdere**, fără acces la rapoarte. Alege gestiunea și lotul, apoi introdu cantitatea și motivul, de exemplu 0,250 kg de produs expirat. Pierderea scade soldul lotului din gestiunea selectată.
3. Încasările și costurile folosesc vizitele închise în perioada aleasă, după ora României. Consumul și pierderile folosesc data mișcării. Stocul curent se evaluează la costul fiecărui lot. Centralizatorul separă cantitățile expirate de cele care expiră azi sau în următoarele șapte zile. Tabelul fizic separă stocul de marfa în tranzit, fără a o adăuga de două ori.
4. Marja afișată scade costul ingredientelor din valoarea produselor. Pentru porțiile fără cost cunoscut, marja este parțială. Valorile fără acces sau fără date suficiente rămân distincte de zero. Mișcările vechi fără clasificare nu apar la consum.

## O tură în aplicație

1. În **Echipă**, ospătarul începe tura. În **Planul locației** deschide o vizită, ajustează numărul de persoane și comunică PIN-ul. În **Stații și opțiuni**, administratorul alege destinația și opțiunile tarifate pentru fiecare produs.
2. Din QR-ul punctului, **Cheamă personalul** deschide o cerere independentă de coș. Personalul alege **Preia**, apoi **Încheie**.
3. Cu **Comandă produsul**, oaspetele introduce PIN-ul, alege cantitatea și opțiunile și verifică produsele proprii sau coșul comun. **Confirmă și trimite** creează o cerere de comandă.
4. În **Comenzi de confirmat**, angajatul acceptă sau refuză motivat. Oaspetele vede decizia în **Comenzi și notă**. La acceptare, produsele intră în **Bucătărie și bar**, stocul scade conform rețetei și nota include suma. Livrările deja confirmate, importate separat, intră direct în pregătire.
5. În **Note de plată**, personalul înregistrează sume parțiale, împarte nota și separă bacșișul. După servire, încasare și rezolvarea cererilor închide vizita din plan. Înregistrarea manuală a plății nu procesează carduri.
6. În **Clienți**, istoricul conturilor și preferințele sunt separate pe local. Se acordă un punct la 10 lei cumulați din comenzi proprii în vizite închise. Folosirea punctelor se înregistrează manual. **Rapoarte** calculează încasări, timpi, marjă după ingrediente și rezultate pe ospătar.
7. În **Integrări**, administratorul importă livrări din JSON sau le introduce manual la un punct liber. Poate exporta zilnic notele închise pentru POS și sumele pe cameră pentru PMS. [TD-10](../technical-debt/10-integrari-live.md) descrie conexiunile care cer furnizori externi.

## Configurare pentru un proiect Supabase separat

Pentru o lansare, urmează [ghidul de găzduire](deployment.md). Verifică separat [ce conține depozitul](../SECURITY.md) înainte de o eventuală publicare a surselor.

Folosește un proiect dedicat cu migrările din [supabase/migrations](../supabase/migrations) aplicate în ordine. Dacă proiectul are deja modificări manuale, reconciliază istoricul înainte de sincronizare. Expune doar schema `public` prin PostgREST.

1. Copiază [.env.example](../.env.example) în `.env.local` și completează `VITE_SUPABASE_URL` și `VITE_SUPABASE_PUBLISHABLE_KEY` cu adresa proiectului și cheia publicabilă. Toate valorile `VITE_*` folosite de interfață sunt vizibile în browser.
2. Configurează adresa aplicației, redirecționările Auth și, dacă este cazul, livrarea mesajelor de confirmare.
3. Pentru dezvoltare cu acel proiect folosește `npm run dev`. Comanda `npm run local` selectează întotdeauna instanța Docker.
4. Pentru găzduire statică rulează `npm run build` și configurează întoarcerea la `index.html` pentru `/admin`, `/admin/<slug>`, `/servire`, `/servire/<slug>` și `/m/<slug>`.
