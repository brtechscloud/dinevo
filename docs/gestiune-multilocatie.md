# Gestiune pentru mai multe locații

Obiectivul este ca echipa să poată urmări aceeași marfă de la factura furnizorului până la consum, transfer, pierdere sau retur. Administratorul vede ce s-a întâmplat la fiecare punct de lucru, cine a confirmat operația și ce cantitate mai așteaptă.

Bifăm fiecare rezultat după verificarea lui în aplicația locală. Folosim date fictive, aceeași identitate în toate locațiile și acces explicit în fiecare dintre ele. Păstrăm documentele și recepțiile deja salvate.

## 1. Recepție și diferențe de marfă

- [ ] **NIR precompletat.** Gestionarul verifică articolele din factură și cantitățile acceptate. Poate regăsi și tipări nota aferentă unei recepții.
- [ ] **Corectarea repartizării.** Administratorul poate muta cantități încă nelivrate la alt punct al aceleiași firme. Ce a intrat deja în stoc rămâne la destinația inițială.
- [ ] **Diferențe.** Gestionarul distinge marfa lipsă, deteriorată sau refuzată și consemnează cantitatea și motivul. Produsele respinse nu cresc stocul.
- [ ] **Închidere justificată.** O livrare parțială poate rămâne deschisă sau poate fi închisă cu diferență definitivă. Istoricul păstrează ce s-a acceptat și ce a lipsit.
- [ ] **Retur către furnizor.** Returul este legat de recepția inițială și nu depășește cantitatea disponibilă și cea returnabilă.
- [ ] **Facturi storno.** Administratorul leagă documentul de corecție de factura inițială și urmărește cantitatea și valoarea corectate fără a descărca stocul de două ori.

Exemplu de acceptare pentru o factură cu două destinații. Dacă din 1,2 l s-a primit 1 l și furnizorul confirmă că diferența nu mai sosește, închiderea consemnează 0,2 l lipsă. Stocul celeilalte locații rămâne neschimbat.

## 2. Transferuri între gestiuni

- [ ] **Depozit central opțional.** O firmă poate păstra marfă în depozit și poate lucra și fără depozit central.
- [ ] **Gestiuni distincte.** Gestionarul poate muta articole între locații, depozit, bucătărie și bar, cu aceeași unitate de măsură.
- [ ] **Expediere și recepție.** Sursa scade la expediere, cantitatea în tranzit rămâne vizibilă, destinația crește la confirmare. Un refuz are rezultat explicit.
- [ ] **Trasabilitate.** Ambele părți regăsesc sursa, destinația, articolul, cantitatea, responsabilii, momentele și starea. Retrimiterea aceleiași operații nu dublează mișcarea.

## 3. Roluri și permisiuni

- [ ] **Șapte roluri.** Administrator, manager, gestionar, bucătar, barman, ospătar și recepționer au ecrane și acțiuni potrivite activității.
- [ ] **Configurare pe locație.** Același cont poate avea roluri și permisiuni diferite la două locații. Modificările sunt aplicate de server și vizibile în interfață.
- [ ] **Date sensibile.** Accesul la costuri este separat de accesul la încasări și date financiare. Rapoartele, istoricul și apelurile directe respectă aceleași limite.

## 4. Aprovizionare

- [ ] **Furnizori.** Responsabilul salvează datele de contact, condițiile și articolele pentru fiecare furnizor.
- [ ] **Istoric de prețuri.** Costurile unitare pot fi urmărite pe ingredient și furnizor, până la documentul de origine.
- [ ] **Scumpiri.** O creștere este semnalată față de prețul anterior comparabil, cu diferența vizibilă.
- [ ] **Necesar estimat.** Propunerea ține cont de consum, stoc, prag și livrări așteptate. Responsabilul vede baza calculului și poate ajusta cantitățile.
- [ ] **Comandă către furnizor.** Responsabilul aprobă articolele și data, pregătește documentul pentru transmitere și urmărește recepția. Orice expediere externă este inițiată explicit de utilizator.

## 5. Centralizator

- [ ] **Stocuri și valori.** Administratorul vede soldurile fiecărei locații și ale depozitelor, fără dublarea mărfii în tranzit.
- [ ] **Consum și costuri.** Pentru perioada aleasă, valorile pot fi explicate prin operațiile înregistrate. Costurile necunoscute sunt afișate distinct.
- [ ] **Pierderi.** Gestionarul înregistrează cantitatea și motivul unei pierderi. Efectul este vizibil în stoc și în raport.
- [ ] **Marje.** Utilizatorii autorizați pot urmări vânzările, costurile și marja, inclusiv perioadele cu date incomplete.
- [ ] **Comparații.** Punctele de lucru pot fi comparate pe același interval, cu filtrare după firmă și respectarea permisiunilor.

## Condiții de predare

- [ ] O bază nouă și baza existentă acceptă migrările. Contractul TypeScript corespunde bazei și aplicația se compilează din versiunea integrată.
- [ ] Datele fictive confirmă fluxurile pe desktop și în vizualizarea mobilă. Accesul anonim, accesul altui proprietar și drepturile insuficiente sunt verificate prin API.
- [ ] Ghidul de operare descrie reproducerea, deciziile și limitele. Istoricul Git separă funcționalitățile și păstrează modificările independente din workspace.

## Verificări și limite

În curs de implementare locală. Nu se trimit comenzi reale și nu se publică modificări externe.
