# TD-10 · Conectarea furnizorilor externi

| Flux disponibil | Ce depinde de furnizor |
| --- | --- |
| Plăți parțiale, împărțire, numerar, card și bacșiș înregistrate manual | Procesator și cont comercial, autorizare și decontare, evenimente semnate, rambursare și reconciliere. Înregistrarea locală nu debitează un card. |
| Export POS cu linii și încasări pe note închise | Furnizor POS, corespondența produselor și taxelor, fiscalizare, confirmare și reconciliere. Fișierul nu emite documente fiscale. |
| Export PMS pentru încasări pe cameră | Furnizor hotelier, verificarea rezervării și a folio-ului, postare și confirmare din PMS. |
| Introducere manuală sau import JSON de livrări cu referință unică | API de partener, corespondența catalogului și a modificatorilor, semnarea evenimentelor, transmiterea stărilor și anulărilor. |
| Comenzi interne de aprovizionare și recepție integrală | Trimiterea către furnizor cere un canal și un destinatar aprobat. |
| [Facturi primite](../docs/operations.md#conectarea-la-spv) prin fișier sau conector local SPV, cu repartizări și recepții parțiale | Confirmarea adresei de revenire și a autorizării cu aplicație ANAF și certificat calificat, documente reprezentative, validarea semnăturii MF, storno, reconcilierea diferențelor definitive și corectarea unei repartizări. Pentru găzduire este necesar un serviciu pentru tokenuri și callback HTTPS. |
| Autentificare prin e-mail Supabase | Pentru înscrieri externe, configurarea unui expeditor SMTP autorizat și a domeniului de trimitere. Confirmarea prin e-mail rămâne activă în cloud. |

Secretele furnizorilor se configurează pe server. Activarea fiecărui conector depinde de documentația și accesul furnizorului ales. Până atunci rămân disponibile operațiunile din prima coloană.
