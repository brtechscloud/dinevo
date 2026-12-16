# Gestiune pentru mai multe locații

Obiectivul este ca echipa să poată urmări aceeași marfă de la factura furnizorului până la consum, transfer, pierdere sau retur. Administratorul vede ce s-a întâmplat la fiecare punct de lucru, cine a confirmat operația și ce cantitate mai așteaptă.

Fiecare rezultat bifat are o probă locală în interfață sau prin API. Folosim date fictive, aceeași identitate în toate locațiile și drepturi verificate separat la fiecare punct de lucru.

## 1. Recepție și diferențe de marfă

- [x] **NIR precompletat.** Gestionarul verifică articolele din factură și cantitățile acceptate. Poate regăsi și tipări nota aferentă unei recepții.
- [x] **Corectarea repartizării.** Administratorul poate muta cantități încă nelivrate la alt punct al aceleiași firme. Ce a intrat deja în stoc rămâne la destinația inițială.
- [x] **Diferențe.** Gestionarul distinge marfa lipsă, deteriorată sau refuzată și consemnează cantitatea și motivul. Produsele respinse nu cresc stocul.
- [x] **Închidere justificată.** O livrare parțială poate rămâne deschisă sau poate fi închisă cu diferență definitivă. Istoricul păstrează ce s-a acceptat și ce a lipsit.
- [x] **Retur către furnizor.** Returul este legat de recepția inițială și nu depășește cantitatea disponibilă și cea returnabilă.
- [x] **Facturi storno.** Administratorul leagă documentul de corecție de factura inițială și urmărește cantitatea și valoarea corectate fără a descărca stocul de două ori.

Exemplu de acceptare pentru o factură cu două destinații. Dacă din 1,2 l s-a primit 1 l și furnizorul confirmă că diferența nu mai sosește, închiderea consemnează 0,2 l lipsă. Stocul celeilalte locații rămâne neschimbat.

## 2. Transferuri între gestiuni

- [x] **Depozit central opțional.** O firmă poate păstra marfă în depozit și poate lucra și fără depozit central.
- [x] **Gestiuni distincte.** Gestionarul poate muta articole între locații, depozit, bucătărie și bar, cu aceeași unitate de măsură.
- [x] **Expediere și recepție.** Sursa scade la expediere, cantitatea în tranzit rămâne vizibilă, destinația crește la confirmare. Un refuz are rezultat explicit.
- [x] **Trasabilitate.** Ambele părți regăsesc sursa, destinația, articolul, cantitatea, responsabilii, momentele și starea. Retrimiterea aceleiași operații nu dublează mișcarea.

## 3. Roluri și permisiuni

- [x] **Șapte roluri.** Administrator, manager, gestionar, bucătar, barman, ospătar și recepționer au ecrane și acțiuni potrivite activității.
- [x] **Configurare pe locație.** Același cont poate avea roluri și permisiuni diferite la două locații. Modificările sunt aplicate de server și vizibile în interfață.
- [x] **Date sensibile.** Accesul la costuri este separat de accesul la încasări și date financiare. Rapoartele, istoricul și apelurile directe respectă aceleași limite.

## 4. Aprovizionare

- [x] **Furnizori.** Responsabilul salvează datele de contact, condițiile și articolele pentru fiecare furnizor.
- [x] **Istoric de prețuri.** Costurile unitare pot fi urmărite pe ingredient și furnizor, până la documentul de origine.
- [x] **Scumpiri.** O creștere este semnalată față de prețul anterior comparabil, cu diferența vizibilă.
- [x] **Necesar estimat.** Propunerea ține cont de consum, stoc, prag și livrări așteptate. Responsabilul vede baza calculului și poate ajusta cantitățile.
- [x] **Comandă către furnizor.** Responsabilul aprobă articolele și data, pregătește documentul pentru transmitere și urmărește recepția. Orice expediere externă este inițiată explicit de utilizator.

## 5. Centralizator

- [x] **Stocuri și valori.** Administratorul vede soldurile fiecărei locații și ale depozitelor, fără dublarea mărfii în tranzit.
- [x] **Consum și costuri.** Pentru perioada aleasă, valorile pot fi explicate prin operațiile înregistrate. Costurile necunoscute sunt afișate distinct.
- [x] **Pierderi.** Gestionarul înregistrează cantitatea și motivul unei pierderi. Efectul este vizibil în stoc și în raport.
- [x] **Marje.** Utilizatorii autorizați pot urmări vânzările, costurile și marja, inclusiv perioadele cu date incomplete.
- [x] **Comparații.** Punctele de lucru pot fi comparate pe același interval, cu filtrare după firmă și respectarea permisiunilor.

## Condiții de predare

- [x] O bază nouă și baza existentă acceptă migrările. Contractul TypeScript corespunde bazei și aplicația se compilează din versiunea integrată.
- [x] Datele fictive confirmă fluxurile pe desktop și în vizualizarea mobilă. Accesul anonim, accesul altui proprietar și drepturile insuficiente sunt verificate prin API.
- [x] Ghidul de operare descrie reproducerea, deciziile și limitele. Istoricul Git separă funcționalitățile și păstrează modificările independente din workspace.

## Verificări și limite

În 16 decembrie 2026 am verificat fluxurile local în Supabase, pe date fictive. [Ghidul de operare](operations.md#gestiune-pentru-mai-multe-locații) descrie pașii. [Inventarul de produs](../technical-debt.md) păstrează separat scenariile mai ample și părțile rămase.

| Parcurs | Rezultat observat |
| --- | --- |
| Recepție și corecții | Din 6 l s-au primit 2 l, s-a repartizat 1 l la alt punct și s-au închis 3 l cu motive distincte. Un retur de 0,2 l a redus stocul de la 11,1 la 10,9 l. Storno ulterior nu a modificat acest sold. |
| Documente | Am deschis NIR-ul cu lot și expirare pentru 3 kg la 4,30 lei/kg. Totalul fără TVA a fost 12,90 lei. [Nota de credit](examples/credit-note.xml) în XML și ZIP a precompletat 0,2 l și 1,70 lei. Am confirmat o singură dată documentul. |
| Transferuri | Din 10 l în depozit și 1 l la bar, transferul a 4 l a lăsat 6 l și 5 l. În altă probă, totalul de 18,6 l s-a păstrat la expediere, în tranzit, la primire și la refuz. |
| Permisiuni | Am verificat cele șapte roluri prin API, invitația de unică folosință și revocarea accesului. Pentru același cont, schimbarea localului a înlocuit ecranul de gestiune cu stația de bar. Fără drepturi financiare sau de cost, valorile au rămas ascunse. |
| Aprovizionare | La pragul de 10 kg, cu 2 kg în stoc și 3 kg așteptate, propunerea a fost 5 kg. După anulare a fost 8 kg. O recepție de 15 kg din 20 kg a lăsat 5 kg deschise și repetarea cererii nu a modificat stocul. O creștere de la 8,50 la 9,10 lei/l a fost afișată ca 0,60 lei. |
| Centralizator | Pentru două porții încasate cu 32 lei, consumul de 0,4 l a costat 3,40 lei. Marja după ingrediente a fost 28,60 lei. O pierdere separată de 0,25 kg la 4,30 lei/kg a fost evaluată la 1,08 lei. |

Am verificat migrarea de la 31 la 42 de versiuni și instalarea de la zero. În baza locală de lucru, factura `SPV-DEMO-1` păstrează cele două recepții și cei 0,2 l rămași. Probele care modifică solduri s-au făcut separat. În browser am folosit ferestre de 1366 px și 390 px, am verificat navigarea cu tastatura și am încercat o recepție peste cantitatea rămasă. Prin API am verificat respingerea accesului neautorizat la localul fictiv și la Miez, precum și conflictul dintre două modificări bazate pe aceeași versiune de catalog.

### Limite cunoscute

- Lotul și data expirării se păstrează pe NIR. Consumul, transferurile și pierderile folosesc soldul ingredientului. Urmărirea până la lotul consumat rămâne [parțială](../proof-of-usecase/gestiune/ges-10-loturi.md).
- Necesarul folosește consumul structurat înregistrat după migrare. Documentele mai vechi nu sunt reconstruite din textul liber al mișcărilor.
- Comanda poate fi tipărită sau pregătită pentru e-mail. Trimiterea se confirmă în clientul de e-mail. Nu am trimis mesaje externe, nu am accesat SPV live și nu am verificat semnături fiscale.
- Am verificat afișarea documentelor și a comenzilor de tipărire. Tipărirea fizică și folosirea unui telefon real rămân de încercat.
