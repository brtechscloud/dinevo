# Datorie tehnică · dinevo.ro

În acest dosar urmărim sarcinile de inginerie. Pentru fluxurile restaurantului, consultă [inventarul de funcționalități](../technical-debt.md).

Alege o singură fișă. De exemplu, poți cere „Implementează doar TD-01 din `app/technical-debt/` și verifică toate criteriile din fișă.”

Ordinea recomandată începe cu riscul de pierdere a modificărilor. Numerele identifică fișele și rămân stabile dacă prioritățile se schimbă.

| Fișă | Rezultat | Depinde de | Stare |
| --- | --- | --- | --- |
| [TD-01](01-concurenta.md) | Test pentru două salvări concurente | — | De făcut |
| [TD-02](02-permisiuni-api.md) | Teste pentru accesul la meniuri prin API | — | De făcut |
| [TD-03](03-migrari.md) | Teste pentru instalare și actualizarea bazei de date | — | De făcut |
| [TD-04](04-preturi-cautare.md) | Teste unitare pentru prețuri și căutare | — | De făcut |
| [TD-05](05-proprietar-client.md) | Test în browser pentru proprietar și client | — | De făcut |
| [TD-06](06-cod-qr.md) | Test de decodare a QR-ului exportat | TD-05 | De făcut |
| [TD-07](07-configurare-build.md) | Oprirea buildului când configurația lipsește sau e invalidă | — | De făcut |
| [TD-08](08-lint.md) | Verificare statică pentru TypeScript și React | — | De făcut |
| [TD-09](09-ci.md) | Integrare continuă cu verificările disponibile | — | De făcut |
| [TD-10](10-integrari-live.md) | Plăți, POS, PMS, livrări, furnizori și SMTP în producție | Acces la furnizori | Parțial |
| [TD-11](11-google-maps.md) | Localizarea și intrarea publică a fiecărei locații pe Google Maps | Adresa locației | De evaluat |
| [TD-12](12-chatgpt.md) | Aplicație ChatGPT și Codex, acces individual la dinevo.ro | Cont eligibil și infrastructură autorizată pentru web | Verificată local |

## Cum lucrezi cu o fișă

1. Citește [regulile](../AGENTS.md) și [pornirea locală](../README.md#pornire-locală). Marchează rândul „În lucru”. Folosește date fictive și resurse locale izolate.
2. Implementează doar cerința fișei. Comenzile npm din fișe sunt propuneri. Documentează comanda efectivă și condițiile de rulare în depozit.
3. Bifează criteriile verificate. Lasă deschise verificările pe care nu le-ai putut executa și notează motivul.
4. Când toate criteriile sunt îndeplinite, adaugă în fișă data, comanda și rezultatul observat. Marchează rândul „Închisă” și păstrează fișa ca referință.
