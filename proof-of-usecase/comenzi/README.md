# Comenzi, preparare și livrare

[Indexul funcționalităților](../../technical-debt.md#comenzi) · [Surse și parcursuri](../README.md)

Fiecare fișă descrie un scenariu propus pentru dinevo.ro. Sursele documentează funcții de piață. Datele de probă și criteriile de acceptare sunt propuneri proprii. Integrarea cu parteneri externi se verifică prin simulare până la confirmarea accesului.

<!-- cases:start -->

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| COM-01 | [Comandă prin QR la masă](com-01-comanda-qr.md) | Clientul scanează codul mesei, alege produsele și trimite comanda direct restaurantului. | Propus |
| COM-02 | [Comandă preluată de ospătar](com-02-comanda-ospatar.md) | Ospătarul înregistrează la masă produsele solicitate și transmite comanda către stațiile de preparare. | Propus |
| COM-03 | [Opțiuni și suplimente](com-03-optiuni.md) | Clientul personalizează fiecare porție și vede costul suplimentelor înainte de confirmarea comenzii. | Propus |
| COM-04 | [Acceptarea comenzilor](com-04-acceptare.md) | Responsabilul de tură acceptă sau refuză comenzile noi și comunică timpul estimat. | Propus |
| COM-05 | [Comandă online la pachet](com-05-ridicare.md) | Clientul comandă online, alege localul pentru ridicare și primește un număr de comandă. | Propus |
| COM-06 | [Comenzi programate](com-06-programare.md) | Clientul rezervă un interval disponibil pentru ridicarea sau livrarea unei comenzi viitoare. | Propus |
| COM-07 | [Terminal de autocomandă](com-07-kiosk.md) | Clientul folosește un terminal din local pentru a comanda fără intervenția personalului. | Propus |
| COM-08 | [Corectarea comenzilor trimise](com-08-corectii.md) | Ospătarul corectează o comandă trimisă și comunică stației doar schimbările necesare. | Propus |
| COM-09 | [Urmărirea comenzii](com-09-stare.md) | Clientul urmărește din browser acceptarea, prepararea și finalizarea propriei comenzi. | Propus |
| COM-10 | [Repartizare între bucătărie și bar](com-10-statii.md) | Sistemul trimite fiecare produs din comandă la stația responsabilă de prepararea lui. | Propus |
| COM-11 | [Ecran de bucătărie (KDS)](com-11-ecran-kds.md) | Bucătarul prioritizează tichetele după timpul de așteptare și marchează preparatele finalizate. | Propus |
| COM-12 | [Bonuri de preparare](com-12-bonuri.md) | Fiecare stație tipărește bonuri de preparare cu porții, observații și destinația comenzii. | Propus |
| COM-13 | [Servire pe feluri](com-13-feluri.md) | Ospătarul dă semnalul pentru prepararea felului următor când masa este pregătită. | Propus |
| COM-14 | [Notificarea ospătarului](com-14-anunt-sala.md) | Bucătăria anunță ospătarul responsabil imediat ce preparatele pot fi duse la masă. | Propus |
| COM-15 | [Panou pentru ridicare](com-15-panou.md) | Clienții văd pe ecran numerele comenzilor în preparare și ale celor gata pentru ridicare. | Propus |
| COM-16 | [Comenzi pentru livrare la domiciliu](com-16-livrare.md) | Clientul trimite restaurantului o comandă pentru livrare la adresa aleasă. | Propus |
| COM-17 | [Zone și tarife de livrare](com-17-zone.md) | Restaurantul stabilește zonele deservite și afișează taxa corespunzătoare adresei înainte de comandă. | Propus |
| COM-18 | [Integrarea platformelor de livrare](com-18-platforme.md) | Restaurantul centralizează comenzile primite prin platformele de livrare în aceeași coadă de producție. | Propus |
| COM-19 | [Verificarea coletului](com-19-ambalare.md) | Responsabilul verifică toate produsele și suplimentele înainte de predarea coletului către curier. | Propus |
| COM-20 | [Alocarea curierilor](com-20-curieri.md) | Dispecerul atribuie livrările curierilor disponibili și urmărește cine a acceptat fiecare cursă. | Propus |
| COM-21 | [Gruparea livrărilor](com-21-grupare.md) | Dispecerul grupează comenzile apropiate pe aceeași cursă și verifică intervalele promise clienților. | Propus |
| COM-22 | [Urmărirea livrării](com-22-urmarire.md) | Clientul urmărește progresul curierului și ora estimată de sosire printr-un link individual. | Propus |
| COM-23 | [Predarea livrării](com-23-predare.md) | Curierul confirmă predarea coletului sau raportează motivul pentru care livrarea a eșuat. | Propus |
| COM-24 | [Comenzi de room service](com-24-room-service.md) | Oaspetele comandă preparate din cameră și urmărește când echipa îi aduce tava. | Propus |
| COM-25 | [Integrare cu PMS hotelier](com-25-pms.md) | Recepția asociază consumația restaurantului cu sejurul activ din sistemul de gestiune hotelieră. | Propus |

<!-- cases:end -->
