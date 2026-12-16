# Trasabilitatea loturilor

Gestionarul trebuie să poată explica soldul fiecărui lot, de la documentul de intrare până la ultimul consum, transfer, retur, inventar sau pierdere. Interfața folosește aceeași identitate și verifică accesul separat pentru fiecare locație.

## Recepție și proveniență

- [ ] Stocurile existente rămân reconciliate cu gestiunile. Intrările care pot fi atribuite cert unei recepții păstrează proveniența. Restul este marcat drept sold inițial.
- [ ] La recepție pot alege gestiunea, codul lotului și expirarea. Fiecare linie de recepție are identitate proprie, chiar când codul se repetă.
- [ ] NIR-ul și registrul identifică sursa, data și cantitatea. Costul este vizibil doar cu permisiunea corespunzătoare.
- [ ] Returul scade numai din lotul primit prin NIR, în limita cantității returnabile și disponibile local.

## Operațiuni

- [ ] Transferul poate indica lotul exact sau poate aloca automat în ordinea expirării. Marfa expediată apare în tranzit până la confirmare.
- [ ] Confirmarea, refuzul și stornarea păstrează lotul, costul și referința comună. Un lot cu sold insuficient nu poate fi completat din altul fără acordul gestionarului.
- [ ] Consumul FEFO selectează întâi loturile care expiră cel mai devreme, apoi cele fără dată. Costul preparatului folosește cantitățile efectiv consumate.
- [ ] Depozitul central, marfa în tranzit și loturile expirate sunt excluse din stocul utilizabil pentru servire. Comanda se respinge integral când nu există cantitatea necesară.
- [ ] Gestionarul înregistrează o pierdere pe lot cu motiv și regăsește mișcarea în registru și centralizator.

## Controlul stocului

- [ ] În Gestiune se pot filtra loturile pe gestiune, ingredient, dată și stare. Expirările sunt semnalate local, iar lipsa datei este explicită.
- [ ] La inventarierea unei gestiuni, diferențele se pot verifica înaintea confirmării. Se pot înregistra și loturi găsite fizic.
- [ ] O mișcare intervenită între numărare și confirmare cere reverificare. Repetarea unei cereri confirmate nu dublează ajustarea.
- [ ] Istoricul arată momentul, operația, responsabilul, cantitatea și soldul. Accesul la datele altui local este verificat pe server.

## Predare

- [ ] Verificări manuale pe date fictive, inclusiv roluri și acces anonim, desktop și ecran îngust.
- [ ] Instalare de la zero și actualizarea bazei locale existente, contract TypeScript, build și inventarul scenariilor sincronizate.
- [ ] Ghid de operare, limite explicite și istoric Git local. Nicio publicare externă.
