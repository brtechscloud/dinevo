# Trasabilitatea loturilor

Gestionarul trebuie să poată explica soldul fiecărui lot, de la documentul de intrare până la ultimul consum, transfer, retur, inventar sau pierdere. Interfața folosește aceeași identitate și verifică accesul separat pentru fiecare locație.

## Recepție și proveniență

- [x] Stocurile existente rămân reconciliate cu gestiunile. Intrările care pot fi atribuite cert unei recepții păstrează proveniența. Restul este marcat drept sold inițial.
- [x] La recepție pot alege gestiunea, codul lotului și expirarea. Fiecare linie de recepție are identitate proprie, chiar când codul se repetă.
- [x] NIR-ul și registrul identifică sursa, data și cantitatea. Costul este vizibil doar cu permisiunea corespunzătoare.
- [x] Returul scade numai din lotul primit prin NIR, în limita cantității returnabile și disponibile local.

## Operațiuni

- [x] Transferul poate indica lotul exact sau poate aloca automat în ordinea expirării. Marfa expediată apare în tranzit până la confirmare.
- [x] Confirmarea, refuzul și stornarea păstrează lotul, costul și referința comună. Un lot cu sold insuficient nu poate fi completat din altul fără acordul gestionarului.
- [x] Consumul FEFO selectează întâi loturile care expiră cel mai devreme, apoi cele fără dată. Costul preparatului folosește cantitățile efectiv consumate.
- [x] Depozitul central, marfa în tranzit și loturile expirate sunt excluse din stocul utilizabil pentru servire. Comanda se respinge integral când nu există cantitatea necesară.
- [x] Gestionarul înregistrează o pierdere pe lot cu motiv și regăsește mișcarea în registru și centralizator.

## Controlul stocului

- [x] În Gestiune se pot filtra loturile pe gestiune, ingredient, dată și stare. Expirările sunt semnalate local, iar lipsa datei este explicită.
- [x] La inventarierea unei gestiuni, diferențele se pot verifica înaintea confirmării. Se pot înregistra și loturi găsite fizic.
- [x] O mișcare intervenită între numărare și confirmare cere reverificare. Repetarea unei cereri confirmate nu dublează ajustarea.
- [x] Istoricul arată momentul, operația, responsabilul, cantitatea și soldul. Accesul la datele altui local este verificat pe server.

## Predare

- [x] Verificări manuale pe date fictive, inclusiv roluri și acces anonim, desktop și ecran îngust.
- [x] Instalare de la zero și actualizarea bazei locale existente, contract TypeScript, build și inventarul scenariilor sincronizate.
- [x] Ghid de operare, limite explicite și istoric Git local. Nicio publicare externă.

## Verificări locale din 16 decembrie 2026

| Operație | Rezultat observat |
| --- | --- |
| Upgrade | Pe baza existentă, aceleași trei solduri și aceleași trei ingrediente înainte și după migrare. Cele două recepții s-au păstrat. Trei loturi au proveniență identificabilă și două sunt solduri inițiale. Instalarea de la zero și upgrade-ul au ajuns la 49 de migrări. |
| Recepție și retur | O factură directă retrimisă a creat un singur lot. Pentru o firmă cu locații, NIR-ul a păstrat gestiunea, costul, lotul și expirarea. Returul de 250 ml retrimis s-a aplicat o singură dată. Un NIR cu lot epuizat a refuzat returul deși mai exista lapte din altă recepție. |
| Transfer | Din 1 kg de cafea A7 au rămas 700 g la sursă și 300 g la destinație. Expedierea explicită a încă 800 g a fost refuzată. O cerere automată de 1 kg a folosit 700 g din A7 și 300 g din A8. Stornarea a refăcut ambele solduri. |
| Între locații | La destinație, din 350 ml primiți au rămas 280 ml după o pierdere de 50 ml și o diferență de inventar de 20 ml. Stornarea întregii cantități a fost refuzată. Proprietarul a văzut împărțirea lotului între locații. Gestionarul limitat la sursă a primit doar soldurile locale și niciun cost. |
| Servire | O livrare de trei cappuccino a consumat 100 ml, 400 ml și 100 ml în ordinea expirării, pentru 3,95 lei. Un necesar mai mare decât stocul utilizabil a fost respins integral. Cererea unui oaspete a rămas fără consum până la acceptare. Repetarea acceptării pentru două porții a scăzut o singură dată 400 ml. |
| Meniu public | După epuizarea stocului utilizabil, cappuccino a apărut epuizat pe același URL, inclusiv cât timp 800 ml erau în tranzit. A redevenit disponibil la confirmarea primirii în bar. |
| Pierderi și inventar | 3 l de sirop minus o pierdere motivată de 750 ml au lăsat 2,25 l. Fără motiv, operația a fost respinsă. Un transfer urmat de refuz a invalidat fișa de numărare chiar dacă soldul revenise la 20 de sticle. O nouă confirmare a corectat soldul la 17. Un lot găsit a fost înregistrat o singură dată. |
| Browser | Pe desktop, filtrul pentru următoarele două zile a afișat doar L1 în bucătărie. Un consum apărut după previzualizare a declanșat recitirea mișcărilor. Am verificat focusul la previzualizare și revenirea cu Escape. La 390 × 844, ajustarea de la 3,94 la 3,90 l a apărut în istoric. |
| Acces și integritate | API-ul a respins accesul anonim și al altui proprietar, inclusiv scrieri în Miez. Nicio diferență între mișcări și soldurile pe lot, între loturi și gestiuni sau între stocul de servire și totalul bucătăriei și barului. Buildul și verificările contractului și indexului au trecut. |

## Limite

- Datele de lucru din verificările funcționale au fost fictive, în instanțe locale temporare. Ecranul îngust a fost emulat. Nu s-au folosit un telefon fizic sau facturi reale din SPV.
- Stocul anterior fără dovadă suficientă nu primește lot sau termen inventat. Un retur pe o recepție istorică fără lot atribuibil este blocat. Un lot descoperit la inventar are cost necunoscut.
- Alertele sunt vizibile în aplicație. Pragul este de două zile în registru și șapte zile în centralizator. O dată necunoscută nu certifică valabilitatea fizică. Operatorul trebuie să o verifice.
- Inventarul confirmă cel mult 100 de linii odată, într-o singură gestiune. Reviziile protejează liniile selectate. Gestiunea rămâne deschisă pentru celelalte operațiuni.
- Istoricul se încarcă integral pentru locația curentă. Pentru volume mari, următorul pas tehnic este paginarea pe lot. În alte locații se văd doar soldurile pozitive autorizate ale aceluiași lot. Pentru mișcările lor se schimbă locația activă.
- [GES-20](../proof-of-usecase/gestiune/ges-20-consum-automat.md) descrie separat consumul la încasarea integrală. Fluxul local consumă la acceptarea comenzii sau importul unei livrări confirmate.
