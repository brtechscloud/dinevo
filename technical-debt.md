# dinevo.ro · Funcționalități pentru restaurante

Fiecare rând deschide o fișă cu actorul, scenariul și criteriile de acceptare. Starea descrie aplicația locală. „Parțial” indică un flux cu pași încă neimplementați. „Propus” denumește un scenariu de evaluat. Ordinea urmărește activitatea unui restaurant, de la pregătirea turei până la raportul de închidere.

[Surse și parcursuri de test](proof-of-usecase/README.md) · [Datorie tehnică de inginerie](technical-debt/README.md) · [Pornire locală](README.md#pornire-locală)

<!-- cases:start -->

**150 funcționalități în 7 domenii.**

| Domeniu | Funcțional local | Parțial | Propus | Total |
| --- | ---: | ---: | ---: | ---: |
| [Conturi, echipă și ture](#echipa) | 7 | 0 | 6 | 13 |
| [Meniu și experiența clientului](#meniu) | 7 | 1 | 20 | 28 |
| [Rezervări și servire în sală](#sala) | 3 | 1 | 20 | 24 |
| [Comenzi, preparare și livrare](#comenzi) | 0 | 0 | 25 | 25 |
| [Încasări și contabilitate](#incasari) | 0 | 0 | 22 | 22 |
| [Gestiune, aprovizionare și producție](#gestiune) | 12 | 2 | 9 | 23 |
| [Management, rapoarte și automatizări](#management) | 1 | 0 | 14 | 15 |
| **Total** | 30 | 4 | 116 | 150 |

<a id="echipa"></a>

## Conturi, echipă și ture

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| ECH-01 | [Înființarea localului](proof-of-usecase/echipa/ech-01-cont-local.md) | Administratorul creează un cont și primește propriul meniu demonstrativ gata de editare. | Funcțional local |
| ECH-02 | [Cont de client](proof-of-usecase/echipa/ech-02-client.md) | Clientul se autentifică din meniul mesei și revine la același punct de servire. | Funcțional local |
| ECH-03 | [Invitarea unui ospătar](proof-of-usecase/echipa/ech-03-invitatie.md) | Administratorul invită un angajat în echipă printr-un cod de unică folosință. | Funcțional local |
| ECH-04 | [Roluri per local](proof-of-usecase/echipa/ech-04-roluri.md) | Utilizatorul schimbă localul activ și primește permisiunile asociate fiecărui rol. | Funcțional local |
| ECH-05 | [Revocarea accesului](proof-of-usecase/echipa/ech-05-revocare.md) | Administratorul retrage accesul unui angajat și eliberează automat solicitările preluate de acesta. | Funcțional local |
| ECH-06 | [Drepturi pe post](proof-of-usecase/echipa/ech-06-posturi.md) | Managerul configurează ce poate consulta și modifica fiecare post din restaurant. | Funcțional local |
| ECH-07 | [Planificarea turelor](proof-of-usecase/echipa/ech-07-ture.md) | Managerul alocă oamenii pe ture și verifică acoperirea fiecărei zone din restaurant. | Propus |
| ECH-08 | [Pontaj și pauze](proof-of-usecase/echipa/ech-08-pontaj.md) | Angajatul înregistrează începutul turei, pauzele și ora plecării din local. | Propus |
| ECH-09 | [Cereri de concediu](proof-of-usecase/echipa/ech-09-absente.md) | Angajatul solicită zile libere, iar managerul verifică turele afectate înaintea aprobării. | Propus |
| ECH-10 | [Predarea turei](proof-of-usecase/echipa/ech-10-predare.md) | Responsabilul transmite turei următoare mesele active, incidentele și sarcinile rămase deschise. | Propus |
| ECH-11 | [Verificări de deschidere și închidere](proof-of-usecase/echipa/ech-11-verificari.md) | Responsabilul distribuie sarcinile de deschidere și verifică finalizarea lor înaintea servirii. | Propus |
| ECH-12 | [Propunere de ture cu AI](proof-of-usecase/echipa/ech-12-plan-ai.md) | Managerul primește un program propus pe baza disponibilității și cererii estimate. | Propus |
| ECH-13 | [Am uitat parola](proof-of-usecase/echipa/ech-13-resetare-parola.md) | Utilizatorul solicită un link prin e-mail, schimbă parola și reintră în cont. | Funcțional local |

<a id="meniu"></a>

## Meniu și experiența clientului

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| MEN-01 | [Meniu prin QR](proof-of-usecase/meniu/men-01-meniu-qr.md) | Clientul scanează codul localului și deschide meniul actual fără autentificare. | Funcțional local |
| MEN-02 | [Export QR pentru tipar](proof-of-usecase/meniu/men-02-export-qr.md) | Administratorul descarcă un cod QR vectorial pentru suporturile tipărite din local. | Funcțional local |
| MEN-03 | [Categorii de meniu](proof-of-usecase/meniu/men-03-categorii.md) | Administratorul creează și reordonează categoriile pentru a ghida parcurgerea meniului. | Funcțional local |
| MEN-04 | [Fișa produsului](proof-of-usecase/meniu/men-04-produse.md) | Administratorul publică produse cu descriere, cantitate, fotografie, preț și categorie. | Funcțional local |
| MEN-05 | [Actualizarea prețului](proof-of-usecase/meniu/men-05-pret-concurent.md) | Administratorul modifică prețul fără să piardă schimbările făcute din altă sesiune. | Funcțional local |
| MEN-06 | [Disponibilitate manuală](proof-of-usecase/meniu/men-06-disponibilitate.md) | Administratorul marchează preparatele epuizate și le reactivează când devin din nou disponibile. | Funcțional local |
| MEN-07 | [Căutare și filtre](proof-of-usecase/meniu/men-07-cautare.md) | Clientul găsește produse după categorie, nume sau descriere, inclusiv fără diacritice. | Funcțional local |
| MEN-08 | [Identitatea vizuală a localului](proof-of-usecase/meniu/men-08-identitate-locala.md) | Administratorul personalizează meniul cu numele, sigla și culorile proprii ale restaurantului. | Parțial |
| MEN-09 | [Import Excel și CSV](proof-of-usecase/meniu/men-09-import-tabel.md) | Administratorul importă produse dintr-un tabel și verifică rândurile problematice înaintea publicării. | Propus |
| MEN-10 | [Scanare meniu tipărit](proof-of-usecase/meniu/men-10-import-ocr.md) | Administratorul extrage preparatele dintr-o fotografie a meniului și corectează rezultatele OCR. | Propus |
| MEN-11 | [Meniu multilingv](proof-of-usecase/meniu/men-11-traduceri.md) | Clientul schimbă limba meniului păstrând categoria selectată și prețurile originale. | Propus |
| MEN-12 | [Traduceri asistate de AI](proof-of-usecase/meniu/men-12-traduceri-ai.md) | Administratorul verifică traducerile generate automat înainte să le publice în meniul localului. | Propus |
| MEN-13 | [Alergeni declarați](proof-of-usecase/meniu/men-13-alergeni.md) | Clientul consultă alergenii declarați de restaurant pentru fiecare preparat din meniu. | Propus |
| MEN-14 | [Valori nutriționale](proof-of-usecase/meniu/men-14-nutritie.md) | Clientul consultă energia și nutrienții preparatului raportate la cantitatea afișată. | Propus |
| MEN-15 | [Aditivi alimentari](proof-of-usecase/meniu/men-15-aditivi.md) | Administratorul asociază aditivii declarați ingredientelor și îi afișează în fișa preparatului. | Propus |
| MEN-16 | [Imagini generate cu AI](proof-of-usecase/meniu/men-16-imagini-ai.md) | Administratorul generează ilustrații pentru preparate și alege individual imaginile publicate. | Propus |
| MEN-17 | [Recomandări AI după preferințe](proof-of-usecase/meniu/men-17-recomandari-ai.md) | Clientul descrie ce dorește și primește sugestii disponibile în bugetul ales. | Propus |
| MEN-18 | [Sugestii complementare și upselling](proof-of-usecase/meniu/men-18-upselling.md) | Clientul vede suplimente potrivite și diferența de preț înainte de alegere. | Propus |
| MEN-19 | [Feedback despre vizită](proof-of-usecase/meniu/men-19-feedback.md) | Clientul evaluează vizita și transmite direct restaurantului un comentariu opțional. | Propus |
| MEN-20 | [Profil de client în CRM](proof-of-usecase/meniu/men-20-crm.md) | Administratorul regăsește vizitele și preferințele declarate de client în fișa acestuia. | Propus |
| MEN-21 | [Card de fidelitate](proof-of-usecase/meniu/men-21-fidelizare.md) | Clientul acumulează puncte la vizite și le schimbă pe recompense disponibile. | Propus |
| MEN-22 | [Promoții programate](proof-of-usecase/meniu/men-22-promotii.md) | Administratorul programează reduceri pentru produse selectate și stabilește perioada de aplicare. | Propus |
| MEN-23 | [Aplicație mobilă personalizată](proof-of-usecase/meniu/men-23-aplicatie-mobila.md) | Clientul accesează meniul și cardul de fidelitate din aplicația mobilă a restaurantului. | Propus |
| MEN-24 | [Meniu PDF pentru tipar](proof-of-usecase/meniu/men-24-meniu-pdf.md) | Administratorul exportă meniul în format PDF pentru folosire la mesele restaurantului. | Propus |
| MEN-25 | [Site sincronizat cu meniul](proof-of-usecase/meniu/men-25-site-restaurant.md) | Administratorul publică pe site oferta localului direct din catalogul folosit în restaurant. | Propus |
| MEN-26 | [Programul restaurantului](proof-of-usecase/meniu/men-26-program.md) | Clientul verifică programul localului și excepțiile de sărbători înaintea unei vizite. | Propus |
| MEN-27 | [Meniuri pe intervale orare](proof-of-usecase/meniu/men-27-meniu-interval.md) | Administratorul publică automat preparatele de mic dejun numai în intervalul configurat. | Propus |
| MEN-28 | [Preferințe de comunicare](proof-of-usecase/meniu/men-28-preferinte-comunicare.md) | Clientul alege canalele prin care primește oferte și își poate retrage acordul. | Propus |

<a id="sala"></a>

## Rezervări și servire în sală

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| SAL-01 | [Rezervare online](proof-of-usecase/sala/sal-01-rezervare-online.md) | Clientul alege ziua, ora și numărul de persoane pentru o masă disponibilă. | Propus |
| SAL-02 | [Calendar de rezervări](proof-of-usecase/sala/sal-02-calendar.md) | Gazda consultă rezervările tuturor canalelor într-un calendar filtrat după zi și zonă. | Propus |
| SAL-03 | [Rezervare pe site-ul localului](proof-of-usecase/sala/sal-03-website.md) | Restaurantul integrează formularul de rezervare în propriul site și urmărește solicitările primite. | Propus |
| SAL-04 | [Rezervări din rețele sociale](proof-of-usecase/sala/sal-04-social-media.md) | Clientul deschide din profilul social formularul localului și rezervă un interval liber. | Propus |
| SAL-05 | [Agent vocal AI pentru rezervări](proof-of-usecase/sala/sal-05-agent-vocal.md) | Agentul vocal AI răspunde la telefon și oferă ore alternative pentru rezervări. | Propus |
| SAL-06 | [Reamintire prin SMS](proof-of-usecase/sala/sal-06-reminder.md) | Clientul primește înaintea vizitei un mesaj cu ora rezervării și opțiunea de reconfirmare. | Propus |
| SAL-07 | [Reprogramarea vizitei](proof-of-usecase/sala/sal-07-modificare.md) | Clientul schimbă ora sau mărimea grupului după verificarea disponibilității pentru noul interval. | Propus |
| SAL-08 | [Anularea unei rezervări](proof-of-usecase/sala/sal-08-anulare.md) | Clientul anulează vizita din confirmare și eliberează imediat locurile pentru alte rezervări. | Propus |
| SAL-09 | [Listă de așteptare](proof-of-usecase/sala/sal-09-asteptare.md) | Gazda înscrie grupurile fără loc și le anunță când apare o masă potrivită. | Propus |
| SAL-10 | [Harta sălii](proof-of-usecase/sala/sal-10-harta.md) | Administratorul desenează zonele restaurantului și stabilește poziția, numărul și capacitatea fiecărei mese. | Propus |
| SAL-11 | [Starea meselor în timp real](proof-of-usecase/sala/sal-11-stare-mese.md) | Echipa vede în timp real mesele libere, rezervate, ocupate și în pregătire. | Propus |
| SAL-12 | [Combinarea automată a meselor](proof-of-usecase/sala/sal-12-combinare.md) | Sistemul propune mese alăturate din aceeași zonă pentru grupurile care depășesc capacitatea individuală. | Propus |
| SAL-13 | [Optimizarea ocupării](proof-of-usecase/sala/sal-13-optimizare.md) | Gazda alege masa recomandată pentru a păstra locuri disponibile grupurilor mai mari. | Propus |
| SAL-14 | [Primire fără rezervare](proof-of-usecase/sala/sal-14-fara-rezervare.md) | Gazda așază vizitatorii fără rezervare la mese libere până la următoarea sosire. | Propus |
| SAL-15 | [Confirmarea ocupării](proof-of-usecase/sala/sal-15-ocupare.md) | Ospătarul confirmă sosirea grupului și marchează masa alocată drept ocupată în sală. | Propus |
| SAL-16 | [Eliberarea mesei](proof-of-usecase/sala/sal-16-eliberare.md) | Ospătarul încheie vizita și redeschide masa după ce personalul finalizează pregătirea. | Propus |
| SAL-17 | [Rezervări neonorate](proof-of-usecase/sala/sal-17-neprezentare.md) | Gazda marchează neprezentarea după perioada de grație și oferă masa grupurilor care așteaptă. | Propus |
| SAL-18 | [QR pentru punctul de servire](proof-of-usecase/sala/sal-18-qr-punct.md) | Administratorul generează un cod QR distinct pentru fiecare masă, zonă de bar sau cameră. | Funcțional local |
| SAL-19 | [Chemarea ospătarului](proof-of-usecase/sala/sal-19-chemare.md) | Clientul cheamă personalul prin codul mesei și urmărește starea cererii pe telefon. | Funcțional local |
| SAL-20 | [Preluarea și închiderea cererii](proof-of-usecase/sala/sal-20-preluare.md) | Ospătarul preia solicitarea din coada localului și confirmă rezolvarea către client. | Funcțional local |
| SAL-21 | [Servire la cameră](proof-of-usecase/sala/sal-21-room-service.md) | Oaspetele solicită servire prin codul camerei și urmărește preluarea până la rezolvare. | Parțial |
| SAL-22 | [Mutarea unei vizite](proof-of-usecase/sala/sal-22-mutare.md) | Ospătarul transferă grupul la altă masă și păstrează solicitările active ale vizitei. | Propus |
| SAL-23 | [Închiderea temporară a unei zone](proof-of-usecase/sala/sal-23-indisponibilitate.md) | Administratorul blochează o zonă pentru renovare sau evenimente și identifică rezervările afectate. | Propus |
| SAL-24 | [Alerte pentru solicitări întârziate](proof-of-usecase/sala/sal-24-alerta.md) | Responsabilul de sală primește o alertă când o solicitare rămâne nepreluată prea mult. | Propus |

<a id="comenzi"></a>

## Comenzi, preparare și livrare

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| COM-01 | [Comandă prin QR la masă](proof-of-usecase/comenzi/com-01-comanda-qr.md) | Clientul scanează codul mesei, alege produsele și trimite comanda direct restaurantului. | Propus |
| COM-02 | [Comandă preluată de ospătar](proof-of-usecase/comenzi/com-02-comanda-ospatar.md) | Ospătarul înregistrează la masă produsele solicitate și transmite comanda către stațiile de preparare. | Propus |
| COM-03 | [Opțiuni și suplimente](proof-of-usecase/comenzi/com-03-optiuni.md) | Clientul personalizează fiecare porție și vede costul suplimentelor înainte de confirmarea comenzii. | Propus |
| COM-04 | [Acceptarea comenzilor](proof-of-usecase/comenzi/com-04-acceptare.md) | Responsabilul de tură acceptă sau refuză comenzile noi și comunică timpul estimat. | Propus |
| COM-05 | [Comandă online la pachet](proof-of-usecase/comenzi/com-05-ridicare.md) | Clientul comandă online, alege localul pentru ridicare și primește un număr de comandă. | Propus |
| COM-06 | [Comenzi programate](proof-of-usecase/comenzi/com-06-programare.md) | Clientul rezervă un interval disponibil pentru ridicarea sau livrarea unei comenzi viitoare. | Propus |
| COM-07 | [Terminal de autocomandă](proof-of-usecase/comenzi/com-07-kiosk.md) | Clientul folosește un terminal din local pentru a comanda fără intervenția personalului. | Propus |
| COM-08 | [Corectarea comenzilor trimise](proof-of-usecase/comenzi/com-08-corectii.md) | Ospătarul corectează o comandă trimisă și comunică stației doar schimbările necesare. | Propus |
| COM-09 | [Urmărirea comenzii](proof-of-usecase/comenzi/com-09-stare.md) | Clientul urmărește din browser acceptarea, prepararea și finalizarea propriei comenzi. | Propus |
| COM-10 | [Repartizare între bucătărie și bar](proof-of-usecase/comenzi/com-10-statii.md) | Sistemul trimite fiecare produs din comandă la stația responsabilă de prepararea lui. | Propus |
| COM-11 | [Ecran de bucătărie (KDS)](proof-of-usecase/comenzi/com-11-ecran-kds.md) | Bucătarul prioritizează tichetele după timpul de așteptare și marchează preparatele finalizate. | Propus |
| COM-12 | [Bonuri de preparare](proof-of-usecase/comenzi/com-12-bonuri.md) | Fiecare stație tipărește bonuri de preparare cu porții, observații și destinația comenzii. | Propus |
| COM-13 | [Servire pe feluri](proof-of-usecase/comenzi/com-13-feluri.md) | Ospătarul dă semnalul pentru prepararea felului următor când masa este pregătită. | Propus |
| COM-14 | [Notificarea ospătarului](proof-of-usecase/comenzi/com-14-anunt-sala.md) | Bucătăria anunță ospătarul responsabil imediat ce preparatele pot fi duse la masă. | Propus |
| COM-15 | [Panou pentru ridicare](proof-of-usecase/comenzi/com-15-panou.md) | Clienții văd pe ecran numerele comenzilor în preparare și ale celor gata pentru ridicare. | Propus |
| COM-16 | [Comenzi pentru livrare la domiciliu](proof-of-usecase/comenzi/com-16-livrare.md) | Clientul trimite restaurantului o comandă pentru livrare la adresa aleasă. | Propus |
| COM-17 | [Zone și tarife de livrare](proof-of-usecase/comenzi/com-17-zone.md) | Restaurantul stabilește zonele deservite și afișează taxa corespunzătoare adresei înainte de comandă. | Propus |
| COM-18 | [Integrarea platformelor de livrare](proof-of-usecase/comenzi/com-18-platforme.md) | Restaurantul centralizează comenzile primite prin platformele de livrare în aceeași coadă de producție. | Propus |
| COM-19 | [Verificarea coletului](proof-of-usecase/comenzi/com-19-ambalare.md) | Responsabilul verifică toate produsele și suplimentele înainte de predarea coletului către curier. | Propus |
| COM-20 | [Alocarea curierilor](proof-of-usecase/comenzi/com-20-curieri.md) | Dispecerul atribuie livrările curierilor disponibili și urmărește cine a acceptat fiecare cursă. | Propus |
| COM-21 | [Gruparea livrărilor](proof-of-usecase/comenzi/com-21-grupare.md) | Dispecerul grupează comenzile apropiate pe aceeași cursă și verifică intervalele promise clienților. | Propus |
| COM-22 | [Urmărirea livrării](proof-of-usecase/comenzi/com-22-urmarire.md) | Clientul urmărește progresul curierului și ora estimată de sosire printr-un link individual. | Propus |
| COM-23 | [Predarea livrării](proof-of-usecase/comenzi/com-23-predare.md) | Curierul confirmă predarea coletului sau raportează motivul pentru care livrarea a eșuat. | Propus |
| COM-24 | [Comenzi de room service](proof-of-usecase/comenzi/com-24-room-service.md) | Oaspetele comandă preparate din cameră și urmărește când echipa îi aduce tava. | Propus |
| COM-25 | [Integrare cu PMS hotelier](proof-of-usecase/comenzi/com-25-pms.md) | Recepția asociază consumația restaurantului cu sejurul activ din sistemul de gestiune hotelieră. | Propus |

<a id="incasari"></a>

## Încasări și contabilitate

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| POS-01 | [Deschiderea turei de casă](proof-of-usecase/incasari/pos-01-deschidere-casa.md) | Casierul declară numerarul inițial și deschide tura pe casa selectată. | Propus |
| POS-02 | [POS pentru restaurant](proof-of-usecase/incasari/pos-02-pos-restaurant.md) | Casierul selectează consumația deschisă și înregistrează încasarea la punctul de vânzare. | Propus |
| POS-03 | [Cererea notei de plată](proof-of-usecase/incasari/pos-03-cerere-nota.md) | Clientul cere nota de pe telefon și indică metoda de plată preferată. | Propus |
| POS-04 | [Nota detaliată](proof-of-usecase/incasari/pos-04-nota-detaliata.md) | Clientul verifică produsele, cantitățile și sumele rămase înainte de a plăti. | Propus |
| POS-05 | [Împărțirea notei pe produse](proof-of-usecase/incasari/pos-05-impartire-produse.md) | Ospătarul mută produsele alese pe note distincte și verifică totalul inițial. | Propus |
| POS-06 | [Împărțirea notei pe sume](proof-of-usecase/incasari/pos-06-impartire-sume.md) | Ospătarul alocă fiecărui client o sumă și vede cât rămâne nealocat. | Propus |
| POS-07 | [Împărțirea egală a notei](proof-of-usecase/incasari/pos-07-impartire-egala.md) | Grupul împarte nota egal și vede cum se distribuie ultimii bani. | Propus |
| POS-08 | [Plată individuală la masă](proof-of-usecase/incasari/pos-08-plata-individuala.md) | Fiecare client achită propria parte de pe telefon și urmărește soldul mesei. | Propus |
| POS-09 | [Plată contactless](proof-of-usecase/incasari/pos-09-contactless.md) | Casierul trimite suma către terminal și așteaptă confirmarea plății contactless. | Propus |
| POS-10 | [Metode de plată combinate](proof-of-usecase/incasari/pos-10-plata-combinata.md) | Casierul înregistrează numerar și card pentru aceeași notă, păstrând contribuțiile distincte. | Propus |
| POS-11 | [Tichete de masă](proof-of-usecase/incasari/pos-11-tichete.md) | Casierul aplică suma confirmată prin tichete și încasează separat diferența rămasă. | Propus |
| POS-12 | [Bacșiș opțional](proof-of-usecase/incasari/pos-12-bacsis.md) | Clientul adaugă un bacșiș opțional și verifică suma totală înaintea confirmării. | Propus |
| POS-13 | [Recuperarea unei plăți întrerupte](proof-of-usecase/incasari/pos-13-confirmare-intarziata.md) | Casierul verifică rezultatul unei plăți întrerupte înainte de a relua încasarea. | Propus |
| POS-14 | [Retur parțial](proof-of-usecase/incasari/pos-14-retur.md) | Responsabilul aprobă restituirea unei sume și păstrează legătura cu plata inițială. | Propus |
| POS-15 | [Mișcări de numerar](proof-of-usecase/incasari/pos-15-miscari-numerar.md) | Casierul consemnează intrările și ieșirile de numerar împreună cu motivul fiecărei operațiuni. | Propus |
| POS-16 | [Fiscalizarea bonului](proof-of-usecase/incasari/pos-16-fiscalizare.md) | Casierul urmărește emiterea bonului prin stația fiscală simulată pentru nota achitată. | Propus |
| POS-17 | [Factură din nota de plată](proof-of-usecase/incasari/pos-17-factura.md) | Casierul generează o factură din consumația selectată și verifică datele cumpărătorului. | Propus |
| POS-18 | [Transmitere e-Factura](proof-of-usecase/incasari/pos-18-e-factura.md) | Administratorul urmărește transmiterea facturilor și verifică răspunsurile primite de la simulatorul SPV. | Propus |
| POS-19 | [Factură storno](proof-of-usecase/incasari/pos-19-storno.md) | Administratorul corectează o factură și urmărește documentul storno asociat facturii originale. | Propus |
| POS-20 | [Export contabil](proof-of-usecase/incasari/pos-20-export-contabil.md) | Contabilul exportă documentele localului pentru perioada aleasă și verifică totalurile înaintea predării. | Propus |
| POS-21 | [Reconcilierea încasărilor](proof-of-usecase/incasari/pos-21-reconciliere.md) | Responsabilul compară încasările pe metode cu numerarul numărat și totalul terminalului. | Propus |
| POS-22 | [Închiderea turei de casă](proof-of-usecase/incasari/pos-22-inchidere-casa.md) | Responsabilul validează soldul final și predă casa următorului coleg cu istoricul complet. | Propus |

<a id="gestiune"></a>

## Gestiune, aprovizionare și producție

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| GES-01 | [Catalog de ingrediente](proof-of-usecase/gestiune/ges-01-ingrediente.md) | Gestionarul definește ingredientele și unitățile folosite în stocuri, recepții și rețete. | Propus |
| GES-02 | [Conversia ambalajelor](proof-of-usecase/gestiune/ges-02-ambalaje.md) | Gestionarul convertește cantitățile din ambalajele furnizorilor în unitățile folosite de bucătărie. | Propus |
| GES-03 | [Fișa furnizorului](proof-of-usecase/gestiune/ges-03-furnizori.md) | Responsabilul de achiziții păstrează produsele, contactele și condițiile de livrare ale fiecărui furnizor. | Funcțional local |
| GES-04 | [Prețuri de achiziție](proof-of-usecase/gestiune/ges-04-preturi-achizitie.md) | Responsabilul de achiziții compară ultimul cost unitar al ingredientului la fiecare furnizor. | Funcțional local |
| GES-05 | [Praguri de stoc](proof-of-usecase/gestiune/ges-05-praguri.md) | Gestionarul primește alerte când stocul unui ingredient atinge limita stabilită pentru depozit. | Propus |
| GES-06 | [Propuneri de aprovizionare](proof-of-usecase/gestiune/ges-06-aprovizionare.md) | Aplicația propune cantitățile de cumpărat ținând cont de stoc și livrările confirmate. | Funcțional local |
| GES-07 | [Comandă către furnizor](proof-of-usecase/gestiune/ges-07-comanda-furnizor.md) | Responsabilul de achiziții aprobă și transmite furnizorului cantitățile necesare pentru data aleasă. | Parțial |
| GES-08 | [Recepția mărfii](proof-of-usecase/gestiune/ges-08-receptie.md) | Gestionarul compară marfa livrată cu cea comandată și înregistrează numai cantitățile acceptate. | Funcțional local |
| GES-09 | [Notă de recepție precompletată](proof-of-usecase/gestiune/ges-09-nir.md) | Aplicația preia liniile facturii furnizorului și pregătește nota de recepție pentru verificare. | Funcțional local |
| GES-10 | [Trasabilitatea loturilor](proof-of-usecase/gestiune/ges-10-loturi.md) | Gestionarul urmărește fiecare lot de la recepție până la consum sau transfer. | Funcțional local |
| GES-11 | [Termene de valabilitate](proof-of-usecase/gestiune/ges-11-valabilitate.md) | Gestionarul identifică loturile care se apropie de expirare și verifică stocul rămas. | Funcțional local |
| GES-12 | [Stocuri pe locații](proof-of-usecase/gestiune/ges-12-stocuri-locatii.md) | Administratorul verifică stocurile pe fiecare locație și depozit la care are acces. | Funcțional local |
| GES-13 | [Transfer între depozite](proof-of-usecase/gestiune/ges-13-transfer.md) | Gestionarul mută marfa între depozite și verifică soldurile ambelor gestiuni după transfer. | Funcțional local |
| GES-14 | [Fișa de magazie](proof-of-usecase/gestiune/ges-14-fisa-magazie.md) | Gestionarul verifică intrările, ieșirile și soldul unui ingredient în ordinea operațiunilor. | Parțial |
| GES-15 | [Rețetar pe porții](proof-of-usecase/gestiune/ges-15-retetar.md) | Bucătarul stabilește ingredientele și cantitățile necesare pentru un număr precis de porții. | Propus |
| GES-16 | [Cost de producție pe porție](proof-of-usecase/gestiune/ges-16-cost-productie.md) | Administratorul calculează costul ingredientelor pentru fiecare porție pe baza rețetei și prețurilor de achiziție. | Propus |
| GES-17 | [Necesar de materii prime](proof-of-usecase/gestiune/ges-17-necesar-productie.md) | Bucătarul calculează cantitățile lipsă înainte de a porni producția pentru tura următoare. | Propus |
| GES-18 | [Producție de semipreparate](proof-of-usecase/gestiune/ges-18-semipreparate.md) | Bucătarul transformă ingredientele consumate în stoc de semipreparate utilizabile în alte rețete. | Propus |
| GES-19 | [Randament de producție](proof-of-usecase/gestiune/ges-19-randament.md) | Bucătarul compară cantitatea obținută efectiv cu randamentul prevăzut în rețeta de producție. | Propus |
| GES-20 | [Consum automat din rețetă](proof-of-usecase/gestiune/ges-20-consum-automat.md) | Aplicația scade din stoc ingredientele aferente porțiilor vândute după confirmarea plății integrale. | Propus |
| GES-21 | [Pierderi și risipă](proof-of-usecase/gestiune/ges-21-pierderi.md) | Gestionarul înregistrează cantitatea pierdută, lotul afectat și motivul scoaterii din stoc. | Funcțional local |
| GES-22 | [Inventar fizic](proof-of-usecase/gestiune/ges-22-inventar.md) | Gestionarul compară cantitățile numărate cu soldurile înregistrate și verifică diferențele înaintea ajustării. | Funcțional local |
| GES-23 | [Retur către furnizor](proof-of-usecase/gestiune/ges-23-retur-furnizor.md) | Gestionarul returnează marfa necorespunzătoare și leagă cantitatea restituită de recepția inițială. | Funcțional local |

<a id="management"></a>

## Management, rapoarte și automatizări

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| RAP-01 | [Vânzări zilnice](proof-of-usecase/management/rap-01-vanzari.md) | Managerul compară vânzările zilei cu perioada anterioară și explică diferențele pe canale. | Propus |
| RAP-02 | [Valoarea medie a notei](proof-of-usecase/management/rap-02-bon-mediu.md) | Managerul urmărește bonul mediu și numărul notelor achitate în fiecare tură. | Propus |
| RAP-03 | [Popularitatea produselor](proof-of-usecase/management/rap-03-produse.md) | Administratorul ordonează preparatele după porții vândute sau după valoarea vânzărilor din perioadă. | Propus |
| RAP-04 | [Marjă pe preparat](proof-of-usecase/management/rap-04-marja.md) | Managerul compară prețul de vânzare și costul rețetei pentru fiecare preparat. | Propus |
| RAP-05 | [Activitate pe ospătar](proof-of-usecase/management/rap-05-ospatari.md) | Șeful de sală verifică mesele deservite și vânzările atribuite fiecărui ospătar din tură. | Propus |
| RAP-06 | [Timpul de preluare](proof-of-usecase/management/rap-06-asteptare.md) | Managerul identifică zonele unde clienții așteaptă prea mult după chemarea personalului. | Propus |
| RAP-07 | [Timpi de preparare](proof-of-usecase/management/rap-07-bucatarie.md) | Bucătarul șef compară durata preparării pe stații și identifică întârzierile din orele aglomerate. | Propus |
| RAP-08 | [Rotația meselor](proof-of-usecase/management/rap-08-ocupare.md) | Gazda analizează durata vizitelor și gradul de ocupare pentru fiecare zonă a restaurantului. | Propus |
| RAP-09 | [Costul turelor](proof-of-usecase/management/rap-09-cost-ture.md) | Managerul compară costul orelor lucrate cu vânzările realizate în același interval. | Propus |
| RAP-10 | [Comparație între localuri](proof-of-usecase/management/rap-10-locatii.md) | Proprietarul compară indicatorii restaurantelor pe care le administrează dintr-un singur cont. | Funcțional local |
| RAP-11 | [Rezultatul operațional](proof-of-usecase/management/rap-11-rezultat.md) | Administratorul urmărește efectul costurilor cu marfa, personalul și chiria asupra rezultatului lunar. | Propus |
| RAP-12 | [Asistent AI pentru rapoarte](proof-of-usecase/management/rap-12-intrebari-ai.md) | Managerul întreabă despre vânzări în limbaj natural și verifică datele folosite în răspuns. | Propus |
| RAP-13 | [Asistent AI pentru catalog](proof-of-usecase/management/rap-13-catalog-ai.md) | Administratorul descrie modificările de meniu și aprobă diferențele propuse înaintea publicării. | Propus |
| RAP-14 | [Istoricul modificărilor](proof-of-usecase/management/rap-14-jurnal.md) | Administratorul verifică cine a modificat prețurile, permisiunile sau disponibilitatea produselor din local. | Propus |
| RAP-15 | [Raport automat de închidere](proof-of-usecase/management/rap-15-proceduri.md) | Responsabilul primește la finalul turei un rezumat al vânzărilor și excepțiilor nerezolvate. | Propus |

<!-- cases:end -->
