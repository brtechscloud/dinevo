# Încasări și contabilitate

[Indexul funcționalităților](../../technical-debt.md#incasari) · [Surse și parcursuri](../README.md)

Scenarii propuse pentru dinevo.ro. Toate exemplele folosesc date fictive, simulator de plăți și documente de test. Sursele descriu funcțiile de referință. Criteriile de acceptare exprimă comportamentul propus pentru dinevo.ro.

<!-- cases:start -->

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| POS-01 | [Deschiderea turei de casă](pos-01-deschidere-casa.md) | Casierul declară numerarul inițial și deschide tura pe casa selectată. | Propus |
| POS-02 | [POS pentru restaurant](pos-02-pos-restaurant.md) | Casierul selectează consumația deschisă și înregistrează încasarea la punctul de vânzare. | Propus |
| POS-03 | [Cererea notei de plată](pos-03-cerere-nota.md) | Clientul cere nota de pe telefon și indică metoda de plată preferată. | Propus |
| POS-04 | [Nota detaliată](pos-04-nota-detaliata.md) | Clientul verifică produsele, cantitățile și sumele rămase înainte de a plăti. | Propus |
| POS-05 | [Împărțirea notei pe produse](pos-05-impartire-produse.md) | Ospătarul mută produsele alese pe note distincte și verifică totalul inițial. | Propus |
| POS-06 | [Împărțirea notei pe sume](pos-06-impartire-sume.md) | Ospătarul alocă fiecărui client o sumă și vede cât rămâne nealocat. | Propus |
| POS-07 | [Împărțirea egală a notei](pos-07-impartire-egala.md) | Grupul împarte nota egal și vede cum se distribuie ultimii bani. | Propus |
| POS-08 | [Plată individuală la masă](pos-08-plata-individuala.md) | Fiecare client achită propria parte de pe telefon și urmărește soldul mesei. | Propus |
| POS-09 | [Plată contactless](pos-09-contactless.md) | Casierul trimite suma către terminal și așteaptă confirmarea plății contactless. | Propus |
| POS-10 | [Metode de plată combinate](pos-10-plata-combinata.md) | Casierul înregistrează numerar și card pentru aceeași notă, păstrând contribuțiile distincte. | Propus |
| POS-11 | [Tichete de masă](pos-11-tichete.md) | Casierul aplică suma confirmată prin tichete și încasează separat diferența rămasă. | Propus |
| POS-12 | [Bacșiș opțional](pos-12-bacsis.md) | Clientul adaugă un bacșiș opțional și verifică suma totală înaintea confirmării. | Propus |
| POS-13 | [Recuperarea unei plăți întrerupte](pos-13-confirmare-intarziata.md) | Casierul verifică rezultatul unei plăți întrerupte înainte de a relua încasarea. | Propus |
| POS-14 | [Retur parțial](pos-14-retur.md) | Responsabilul aprobă restituirea unei sume și păstrează legătura cu plata inițială. | Propus |
| POS-15 | [Mișcări de numerar](pos-15-miscari-numerar.md) | Casierul consemnează intrările și ieșirile de numerar împreună cu motivul fiecărei operațiuni. | Propus |
| POS-16 | [Fiscalizarea bonului](pos-16-fiscalizare.md) | Casierul urmărește emiterea bonului prin stația fiscală simulată pentru nota achitată. | Propus |
| POS-17 | [Factură din nota de plată](pos-17-factura.md) | Casierul generează o factură din consumația selectată și verifică datele cumpărătorului. | Propus |
| POS-18 | [Transmitere e-Factura](pos-18-e-factura.md) | Administratorul urmărește transmiterea facturilor și verifică răspunsurile primite de la simulatorul SPV. | Propus |
| POS-19 | [Factură storno](pos-19-storno.md) | Administratorul corectează o factură și urmărește documentul storno asociat facturii originale. | Propus |
| POS-20 | [Export contabil](pos-20-export-contabil.md) | Contabilul exportă documentele localului pentru perioada aleasă și verifică totalurile înaintea predării. | Propus |
| POS-21 | [Reconcilierea încasărilor](pos-21-reconciliere.md) | Responsabilul compară încasările pe metode cu numerarul numărat și totalul terminalului. | Propus |
| POS-22 | [Închiderea turei de casă](pos-22-inchidere-casa.md) | Responsabilul validează soldul final și predă casa următorului coleg cu istoricul complet. | Propus |

<!-- cases:end -->
