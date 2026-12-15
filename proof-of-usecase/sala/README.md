# Rezervări și servire în sală

[Indexul funcționalităților](../../technical-debt.md#sala) · [Surse și parcursuri](../README.md)

La dinevo.ro, o rezervare blochează capacitatea pentru un interval. O vizită începe la sosirea grupului. Un QR identifică punctul de servire, iar personalul confirmă prezența în scenariile propuse.

Fișele folosesc date fictive. Starea descrie aplicația locală. Sursele comerciale documentează ideea de bază, iar criteriile de acceptare descriu comportamentul urmărit pentru dinevo.ro.

<!-- cases:start -->

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| SAL-01 | [Rezervare online](sal-01-rezervare-online.md) | Clientul alege ziua, ora și numărul de persoane pentru o masă disponibilă. | Propus |
| SAL-02 | [Calendar de rezervări](sal-02-calendar.md) | Gazda consultă rezervările tuturor canalelor într-un calendar filtrat după zi și zonă. | Propus |
| SAL-03 | [Rezervare pe site-ul localului](sal-03-website.md) | Restaurantul integrează formularul de rezervare în propriul site și urmărește solicitările primite. | Propus |
| SAL-04 | [Rezervări din rețele sociale](sal-04-social-media.md) | Clientul deschide din profilul social formularul localului și rezervă un interval liber. | Propus |
| SAL-05 | [Agent vocal AI pentru rezervări](sal-05-agent-vocal.md) | Agentul vocal AI răspunde la telefon și oferă ore alternative pentru rezervări. | Propus |
| SAL-06 | [Reamintire prin SMS](sal-06-reminder.md) | Clientul primește înaintea vizitei un mesaj cu ora rezervării și opțiunea de reconfirmare. | Propus |
| SAL-07 | [Reprogramarea vizitei](sal-07-modificare.md) | Clientul schimbă ora sau mărimea grupului după verificarea disponibilității pentru noul interval. | Propus |
| SAL-08 | [Anularea unei rezervări](sal-08-anulare.md) | Clientul anulează vizita din confirmare și eliberează imediat locurile pentru alte rezervări. | Propus |
| SAL-09 | [Listă de așteptare](sal-09-asteptare.md) | Gazda înscrie grupurile fără loc și le anunță când apare o masă potrivită. | Propus |
| SAL-10 | [Harta sălii](sal-10-harta.md) | Administratorul desenează zonele restaurantului și stabilește poziția, numărul și capacitatea fiecărei mese. | Propus |
| SAL-11 | [Starea meselor în timp real](sal-11-stare-mese.md) | Echipa vede în timp real mesele libere, rezervate, ocupate și în pregătire. | Propus |
| SAL-12 | [Combinarea automată a meselor](sal-12-combinare.md) | Sistemul propune mese alăturate din aceeași zonă pentru grupurile care depășesc capacitatea individuală. | Propus |
| SAL-13 | [Optimizarea ocupării](sal-13-optimizare.md) | Gazda alege masa recomandată pentru a păstra locuri disponibile grupurilor mai mari. | Propus |
| SAL-14 | [Primire fără rezervare](sal-14-fara-rezervare.md) | Gazda așază vizitatorii fără rezervare la mese libere până la următoarea sosire. | Propus |
| SAL-15 | [Confirmarea ocupării](sal-15-ocupare.md) | Ospătarul confirmă sosirea grupului și marchează masa alocată drept ocupată în sală. | Propus |
| SAL-16 | [Eliberarea mesei](sal-16-eliberare.md) | Ospătarul încheie vizita și redeschide masa după ce personalul finalizează pregătirea. | Propus |
| SAL-17 | [Rezervări neonorate](sal-17-neprezentare.md) | Gazda marchează neprezentarea după perioada de grație și oferă masa grupurilor care așteaptă. | Propus |
| SAL-18 | [QR pentru punctul de servire](sal-18-qr-punct.md) | Administratorul generează un cod QR distinct pentru fiecare masă, zonă de bar sau cameră. | Funcțional local |
| SAL-19 | [Chemarea ospătarului](sal-19-chemare.md) | Clientul cheamă personalul prin codul mesei și urmărește starea cererii pe telefon. | Funcțional local |
| SAL-20 | [Preluarea și închiderea cererii](sal-20-preluare.md) | Ospătarul preia solicitarea din coada localului și confirmă rezolvarea către client. | Funcțional local |
| SAL-21 | [Servire la cameră](sal-21-room-service.md) | Oaspetele solicită servire prin codul camerei și urmărește preluarea până la rezolvare. | Parțial |
| SAL-22 | [Mutarea unei vizite](sal-22-mutare.md) | Ospătarul transferă grupul la altă masă și păstrează solicitările active ale vizitei. | Propus |
| SAL-23 | [Închiderea temporară a unei zone](sal-23-indisponibilitate.md) | Administratorul blochează o zonă pentru renovare sau evenimente și identifică rezervările afectate. | Propus |
| SAL-24 | [Alerte pentru solicitări întârziate](sal-24-alerta.md) | Responsabilul de sală primește o alertă când o solicitare rămâne nepreluată prea mult. | Propus |

<!-- cases:end -->
