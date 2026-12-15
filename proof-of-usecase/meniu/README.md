# Meniu și experiența clientului

[Indexul funcționalităților](../../technical-debt.md#meniu) · [Surse și parcursuri](../README.md)

Fișele descriu scenarii pentru dinevo.ro. Fiecare reper indică sursa ideii. Criteriile de acceptare sunt specifice produsului nostru. „Funcțional local” se referă la codul existent, „Parțial” la un flux incomplet, iar „Propus” la o funcție de evaluat.

<!-- cases:start -->

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| MEN-01 | [Meniu prin QR](men-01-meniu-qr.md) | Clientul scanează codul localului și deschide meniul actual fără autentificare. | Funcțional local |
| MEN-02 | [Export QR pentru tipar](men-02-export-qr.md) | Administratorul descarcă un cod QR vectorial pentru suporturile tipărite din local. | Funcțional local |
| MEN-03 | [Categorii de meniu](men-03-categorii.md) | Administratorul creează și reordonează categoriile pentru a ghida parcurgerea meniului. | Funcțional local |
| MEN-04 | [Fișa produsului](men-04-produse.md) | Administratorul publică produse cu descriere, cantitate, fotografie, preț și categorie. | Funcțional local |
| MEN-05 | [Actualizarea prețului](men-05-pret-concurent.md) | Administratorul modifică prețul fără să piardă schimbările făcute din altă sesiune. | Funcțional local |
| MEN-06 | [Disponibilitate manuală](men-06-disponibilitate.md) | Administratorul marchează preparatele epuizate și le reactivează când devin din nou disponibile. | Funcțional local |
| MEN-07 | [Căutare și filtre](men-07-cautare.md) | Clientul găsește produse după categorie, nume sau descriere, inclusiv fără diacritice. | Funcțional local |
| MEN-08 | [Identitatea vizuală a localului](men-08-identitate-locala.md) | Administratorul personalizează meniul cu numele, sigla și culorile proprii ale restaurantului. | Parțial |
| MEN-09 | [Import Excel și CSV](men-09-import-tabel.md) | Administratorul importă produse dintr-un tabel și verifică rândurile problematice înaintea publicării. | Propus |
| MEN-10 | [Scanare meniu tipărit](men-10-import-ocr.md) | Administratorul extrage preparatele dintr-o fotografie a meniului și corectează rezultatele OCR. | Propus |
| MEN-11 | [Meniu multilingv](men-11-traduceri.md) | Clientul schimbă limba meniului păstrând categoria selectată și prețurile originale. | Propus |
| MEN-12 | [Traduceri asistate de AI](men-12-traduceri-ai.md) | Administratorul verifică traducerile generate automat înainte să le publice în meniul localului. | Propus |
| MEN-13 | [Alergeni declarați](men-13-alergeni.md) | Clientul consultă alergenii declarați de restaurant pentru fiecare preparat din meniu. | Propus |
| MEN-14 | [Valori nutriționale](men-14-nutritie.md) | Clientul consultă energia și nutrienții preparatului raportate la cantitatea afișată. | Propus |
| MEN-15 | [Aditivi alimentari](men-15-aditivi.md) | Administratorul asociază aditivii declarați ingredientelor și îi afișează în fișa preparatului. | Propus |
| MEN-16 | [Imagini generate cu AI](men-16-imagini-ai.md) | Administratorul generează ilustrații pentru preparate și alege individual imaginile publicate. | Propus |
| MEN-17 | [Recomandări AI după preferințe](men-17-recomandari-ai.md) | Clientul descrie ce dorește și primește sugestii disponibile în bugetul ales. | Propus |
| MEN-18 | [Sugestii complementare și upselling](men-18-upselling.md) | Clientul vede suplimente potrivite și diferența de preț înainte de alegere. | Propus |
| MEN-19 | [Feedback despre vizită](men-19-feedback.md) | Clientul evaluează vizita și transmite direct restaurantului un comentariu opțional. | Propus |
| MEN-20 | [Profil de client în CRM](men-20-crm.md) | Administratorul regăsește vizitele și preferințele declarate de client în fișa acestuia. | Propus |
| MEN-21 | [Card de fidelitate](men-21-fidelizare.md) | Clientul acumulează puncte la vizite și le schimbă pe recompense disponibile. | Propus |
| MEN-22 | [Promoții programate](men-22-promotii.md) | Administratorul programează reduceri pentru produse selectate și stabilește perioada de aplicare. | Propus |
| MEN-23 | [Aplicație mobilă personalizată](men-23-aplicatie-mobila.md) | Clientul accesează meniul și cardul de fidelitate din aplicația mobilă a restaurantului. | Propus |
| MEN-24 | [Meniu PDF pentru tipar](men-24-meniu-pdf.md) | Administratorul exportă meniul în format PDF pentru folosire la mesele restaurantului. | Propus |
| MEN-25 | [Site sincronizat cu meniul](men-25-site-restaurant.md) | Administratorul publică pe site oferta localului direct din catalogul folosit în restaurant. | Propus |
| MEN-26 | [Programul restaurantului](men-26-program.md) | Clientul verifică programul localului și excepțiile de sărbători înaintea unei vizite. | Propus |
| MEN-27 | [Meniuri pe intervale orare](men-27-meniu-interval.md) | Administratorul publică automat preparatele de mic dejun numai în intervalul configurat. | Propus |
| MEN-28 | [Preferințe de comunicare](men-28-preferinte-comunicare.md) | Clientul alege canalele prin care primește oferte și își poate retrage acordul. | Propus |

<!-- cases:end -->
