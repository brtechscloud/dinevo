# Arhitectura dinevo.ro

Aplicația locală folosește React, TypeScript și Supabase. Interfața grupează componentele, modelele și apelurile API pe funcționalități. PostgreSQL verifică accesul și aplică regulile comune mai multor fluxuri.

```text
src/
  main.tsx                montare React și ordinea stilurilor globale
  app/
    App.tsx               rutele publice și selecția locației
    ServicePage.tsx       cont, local activ, interfața echipei
    sections.tsx          navigare pe roluri și încărcare la cerere
    MenuPage.tsx          compune meniul, filtrarea și comenzile editorului
  features/
    auth/                 sesiune, acces, inițializarea meniului
    locations/            organizație, locații și pagina de pornire a echipei
    menu/                 model, prețuri, filtrare, citire și afișare
    catalog/              formulare, validare și operații de scriere
    media/                optimizare, miniaturi, galerii și vizualizare
    qr/                   URL canonic, copiere și export SVG
    team/                 invitații, ture și acces în echipă
    floor/                zone, puncte QR, vizite, PIN și repartizare
      layout/             spații, niveluri, geometrie, repere și editor
    booking/              plan public, preferințe, răspuns la propuneri și urmărire
    reservations/         agendă, disponibilitate, propuneri, confirmare și sosire
    guest/                solicitarea de servire și starea ei
    service/              coadă, notificări, sincronizarea localului
    ordering/             participare, coș și nota oaspetelui
    orders/               opțiuni, confirmări, stații, pregătire și încasări
    inventory/            ingrediente, rețete, consum, achiziții și recepție
      invoices/           citire CSV, UBL și ZIP, conversie și verificare linii
      company/            repartizare și recepții parțiale pe puncte de lucru
      spv/                mesaje primite și previzualizare RO e-Factura
    insights/             clienți, fidelitate, istoric, marjă și timpi
    integrations/         import livrări, export POS și PMS
  shared/
    api/                  clientul Supabase și tipurile schemei publice
    ui/                   controale, identitate, dialoguri și feedback
    workspace.ts          datele localului și contractul ecranelor interne
  styles/                 tokeni, bază și reguli UI comune
server/spv/               conector local OAuth ANAF pentru facturile primite
supabase/migrations/      schema, RPC, granturi și politici RLS
```

## Convenții

- `app` compune funcționalități și deține starea comună ecranului. Editorul, autentificarea și exportul QR se încarcă la cerere prin `React.lazy`.
- Modulele `features/*/api.ts` folosesc [clientul Supabase](src/shared/api/supabase.ts) și [tipurile generate](src/shared/api/database.types.ts) din schema publică. Hook-urile coordonează sesiunea și citirile anulabile. Funcțiile pure de filtrare și conversie lei–bani se află în [model](src/features/menu/model.ts).
- `catalog` consumă tipurile din `menu/model`. Meniul de citire primește opțional o comandă de editare și rămâne independent de formulare. `shared` nu importă din `features` sau `app`.
- Un control ca `IconButton` este o primitivă. `Dialog` îl compune cu gestiunea focusului și închiderea nativă. `ProductCard`, `CategoryFilter` și `ProductForm` au sens în domeniul meniului. Extragem o primitivă când există utilizări comune concrete.
- Stilurile de funcționalitate folosesc [tokenii semantici](src/styles/tokens.css). [Ghidul vizual](DESIGN.md) descrie ierarhia, stările și variațiile responsive.

## Organizație, locații și acces

Un proprietar are o [organizație](supabase/migrations/20261215190000_locations.sql) cu una sau mai multe locații. Fiecare locație păstrează identificatorul din `public.menus`, un slug stabil și propriul catalog, plan, stoc și personal. La inițializare, `create_menu` copiază o singură dată catalogul Miez. `my_menu_slug` identifică prima locație. Locațiile adăugate prin `save_location` pornesc cu un catalog gol.

| Rută | Context |
|---|---|
| `/` și `/m/<slug>` | Miez, respectiv meniul public și rezervările locației. Parametrul `?point=<uuid>` deschide servirea și comenzile la punctul scanat. |
| `/admin` și `/admin/<slug>` | Proprietarul gestionează locațiile și editează catalogul ales. |
| `/servire` și `/servire/<slug>` | Utilizatorul alege o locație accesibilă. Secțiunea din fragmentul URL are prioritate față de pagina implicită `staff_home`. |

Supabase Auth identifică utilizatorul prin `auth.uid()`. PostgreSQL verifică proprietarul prin `menus.owner_id`, apartenența la echipă prin `qr_service.staff` și tura activă pentru operațiunile care o cer. Același cont poate avea roluri și permisiuni diferite în fiecare locație sau poate fi doar client. PostgREST expune schema `public`. Funcțiile RPC controlează accesul la datele interne din `qr_service` și `qr_menu_internal`.

[Invitația](src/features/team/InvitePage.tsx) folosește un cod sau linkul `/servire#invitatie=<cod>`. Pentru reluarea după autentificare, browserul reține temporar codul și expirarea. [Serverul](supabase/migrations/20261215191000_staff_links.sql) păstrează hashul codului. [Extinderea rolurilor](supabase/migrations/20261216000000_roles.sql) asociază invitației rolul ales. Previzualizarea publică întoarce numele locației, rolul și expirarea. Invitația expiră în 15 minute, poate fi revocată individual și se consumă la prima înscriere reușită prin `join_staff`.

### Roluri și limite de acces

[Rolurile](supabase/migrations/20261216000000_roles.sql) sunt administrator, manager, gestionar, bucătar, barman, ospătar și recepționer. Proprietarul este identificat separat prin relația de proprietate. Pentru fiecare locație, rolul oferă permisiuni implicite care pot fi configurate de proprietar. Un membru poate primi și o listă proprie de permisiuni. [Verificările operaționale](supabase/migrations/20261216000001_role_enforcement.sql) rezolvă accesul din sesiunea curentă și locația resursei.

Un membru cu permisiunea de echipă poate administra roluri neadministrative în limita propriilor drepturi. Numai proprietarul modifică șabloanele rolurilor sau acordă rolul de administrator. Identitatea organizației, configurarea fiscală și conectarea SPV rămân la proprietar. Permisiunile pentru costuri și date financiare sunt independente. Proiecțiile RPC elimină valorile fără acces inclusiv din istorice și rapoarte. Acțiunile de servire care cer tură verifică și apartenența activă.

## Catalog și fotografii

[Citirea meniului](src/features/menu/api.ts) cere în paralel catalogul cu `revision`, categorii și produse, respectiv disponibilitatea efectivă prin `menu_availability`. Tipurile `Menu`, `Category` și `Product` derivă din această proiecție. Prețurile sunt în bani întregi. Meniul public recitește disponibilitatea la 15 secunde cât timp fila e vizibilă și la revenirea în filă. Modificările de preț și conținut apar la reîncărcare.

[Browserul](src/features/media/encode.ts) recodifică local fiecare fotografie în două JPEG-uri fără metadatele originale. [PostgreSQL](supabase/migrations/20261215193000_media.sql) validează dimensiunile și salvează imaginile în `qr_service.photos` în aceeași tranzacție cu produsul sau punctul. Un produs acceptă cel mult o fotografie, iar un punct cel mult opt. Prima imagine este coperta. Interfața cere miniaturile separat și imaginea mare la deschidere. Produsele fără fotografie încărcată pot folosi o adresă HTTPS sau imaginea demonstrativă `sample_image`.

### Scrieri și recuperare în editor

[catalogFor](src/features/catalog/api.ts) trimite `expected_revision` din meniul deschis în formular. PostgreSQL verifică permisiunea de catalog și versiunea, apoi confirmă împreună modificarea și noua versiune. Redenumirea locației rămâne la proprietar. Versiunea comună protejează reordonarea și poate produce conflicte chiar la editarea unor produse diferite. Scrierea directă pe produse este blocată. Cheile străine împiedică asocierile între locații și ștergerea unei categorii cu produse.

| Situație | Comportament |
|---|---|
| Salvare confirmată | Editorul închide dialogul și recitește lista. Până la succes, editarea rămâne blocată. La eșec, lista anterioară rămâne vizibilă cu un avertisment și un buton care repetă citirea. |
| Versiune veche, HTTP 409 | Formularul păstrează ce a scris proprietarul. După compararea valorilor, „Actualizează formularul” preia datele noi pentru câmpurile nemodificate. Salvarea cere încă o acțiune explicită. |
| [Element indisponibil, HTTP 404](supabase/migrations/20261215000400_missing_items.sql) | Un ID absent și unul din alt meniu au același răspuns. Un produs șters între timp nu este recreat din formularul vechi. |
| Confirmare lipsă sau conexiune întreruptă | Editorul recitește meniul. Dacă citirea eșuează, formularul rămâne deschis. Reîncercarea repetă doar citirea. |

## Plan și rezervări

[Planul](src/features/floor/layout/types.ts) este un document JSONB versionat pe locație. Un spațiu conține niveluri. Fiecare nivel descrie conturul, pereții, ușile și pozițiile în centimetri întregi. Un punct din `qr_service.points` apare cel mult o dată și poate rămâne în afara planului. QR-ul, zona de servire, capacitatea și vizitele sunt independente de desen. [Reperele](src/features/floor/layout/landmarks.ts) precum strada, grădina sau piscina pot extinde zona vizibilă fără să modifice suprafața utilă.

[Editorul](src/features/floor/layout/usePlan.ts) păstrează schița în filă și verifică geometria. La salvare, PostgreSQL verifică accesul, versiunea, structura și apartenența punctelor. [Reorganizarea](supabase/migrations/20261215183000_booking_layout.sql) păstrează punctele cu rezervări active sau viitoare în spațiul alocat.

1. În [formularul public](src/features/booking/BookingForm.tsx), oaspetele alege spațiul, tipul de loc, numărul de persoane și intervalul. `reservation_plan` întoarce nivelurile relevante și locurile cu capacitate suficientă, inclusiv disponibilitatea lor. Planul, lista și galeria folosesc referințe publice distincte de UUID-urile din QR. Lista funcționează și fără plan.
2. Oaspetele poate indica o preferință sau lăsa alegerea personalului. Fiecare cerere are o cheie aleatoare. [Browserul](src/features/booking/tokens.ts) păstrează în `localStorage` doar cheile de urmărire grupate pe locație. Serverul stochează hashurile și exclude datele de contact din starea publică.
3. Personalul poate confirma locul preferat sau [propune altul](supabase/migrations/20261215200000_visual_reservations.sql). Doar confirmarea blochează punctul. Oaspetele răspunde prin `answer_reservation` cu versiunea propunerii. Acceptarea reverifică disponibilitatea și confirmă rezervarea. Refuzul păstrează cererea în așteptare.
4. [Rezervările confirmate și în curs](supabase/migrations/20261215181000_reservations.sql) folosesc intervale `[sosire, plecare)` protejate de o constrângere de excludere GiST pe punct. Orele sunt interpretate în `Europe/Bucharest` și stocate ca `timestamptz`. Sosirea deschide vizita atomic. [Vizitele fără rezervare](supabase/migrations/20261215182000_walk_ins.sql) verifică rezervările curente.

## Sincronizare și servire

[Panoul echipei](src/features/service/useBoard.ts) folosește un abonament Realtime la `venue_pulses` pentru locația activă. RLS limitează accesul la echipă. Evenimentul transmite doar identificatorul locației și o versiune aleatorie. Panoul și modulul activ recitesc datele prin RPC. Fila vizibilă verifică periodic starea, mai des când conexiunea Realtime lipsește.

Oaspetele poate chema personalul înainte de a primi PIN-ul. Cererea urmează `pending → accepted → done`. PostgreSQL serializează cererile pentru același punct. Retragerea accesului unui ospătar eliberează cererile preluate de el. Clientul păstrează în `sessionStorage` identificatorul cererii active.

## Comandă, consum și închidere

1. Un punct are cel mult o vizită deschisă. PIN-ul temporar permite asocierea la vizită a unei chei aleatorii create în browser. Serverul păstrează doar hashul cheii. Pentru oaspetele autentificat validează și contul.
2. Fiecare oaspete editează propriile linii și poate trimite coșul propriu sau comun. `place_order` compară liniile și cantitățile cu `expected_cart`, verifică prețul și disponibilitatea, apoi mută selecția în `qr_service.submissions` cu starea `pending`. Prețul, opțiunile și stația rămân cele de la trimitere. Reîncercarea folosește același `request_id`.
3. [Personalul decide](supabase/migrations/20261215194000_confirmation.sql) prin `decide_order`. Refuzul cere un motiv. Acceptarea verifică din nou produsele și creează comenzile pe oaspete, liniile pentru stații și consumul de ingrediente în aceeași tranzacție. Abia atunci apar sumele pe notă.
4. Stația avansează produsul prin `queued → preparing → ready → served`. Încasările reduc soldul fără a include bacșișul. Coșul netrimis, comenzile în așteptare, produsele neservite, cererile deschise și soldul restant blochează închiderea.

### Stoc și raportare

Un produs dezactivat manual rămâne indisponibil. `auto_stock` controlează afișarea după disponibilitatea unei porții. Modul manual permite afișarea la stoc redus, dar exclude situația în care porția ar depinde de stoc expirat. La acceptare, [consumul FEFO](supabase/migrations/20261216130000_fefo.sql) blochează ingredientele în ordine stabilă și însumează necesarul tuturor liniilor. Un deficit anulează întreaga tranzacție pentru orice produs cu rețetă. Costul liniei se calculează din cantitățile și prețurile loturilor folosite. Dacă lipsește un cost, rezultatul rămâne necunoscut.

### Facturi pe firmă și stoc pe locație

[O firmă](supabase/migrations/20261215204000_fiscal_companies.sql) este identificată prin proprietar și CIF. O locație poate avea cel mult o firmă activă. [Citirea gestiunii](supabase/migrations/20261215207000_bill_overview.sql) întoarce într-un singur instantaneu firma, destinațiile permise, toate livrările deschise și ultimele 100 de livrări încheiate. Un punct cu rest de primit nu poate fi scos din firmă.

- [Importul](src/features/inventory/invoices/parser.ts) citește CSV, XML UBL și arhive ZIP în browser. Pentru o locație fără firmă se păstrează `receive_invoice`. Asocierea la o firmă blochează această cale directă în PostgreSQL.
- [Repartizarea](supabase/migrations/20261215205000_company_bills.sql) creează un document și câte o livrare pentru fiecare locație destinatară. Cheia cererii identifică o retrimitere identică. Suma cantităților trebuie să coincidă exact cu fiecare linie acceptată. Stocul rămâne neschimbat.
- [Recepția](supabase/migrations/20261215206000_company_receipts.sql) blochează livrarea, însumează recepțiile și verifică ingredientul și unitatea în locația curentă. Costul este cel al liniei salvate. Fiecare confirmare are propria cheie de cerere. Depășirea cantității anulează întreaga tranzacție.
- [Conectorul local](server/spv/plugin.ts) verifică sesiunea activă și firma la fiecare cerere. Tokenurile ANAF rămân în memorie, izolate după utilizator, sesiune și CIF. Doar o descărcare din producție emite o dovadă HMAC pentru sesiune, CIF și ID-ul mesajului. Aceasta confirmă proveniența identificatorului. Liniile revizuite sunt date operaționale, iar semnătura Ministerului Finanțelor nu este validată. Baza păstrează liniile acceptate și identificatorii, fără arhiva originală.

Un client care preia facturi verifică întâi `company_intake`. Proprietarul poate aloca factura prin `allocate_company_bill`. Personalul autorizat confirmă recepția la destinație prin `confirm_bill_receipt` sau prin compatibilul `confirm_bill_delivery`. În lipsa unei confirmări se recitește lista livrărilor înainte de orice nouă scriere.

### Identitatea lotului și garanțiile de stoc

[Registrul](supabase/migrations/20261216100000_lots.sql) separă identitatea intrării (`stock_lots`) de soldul local (`lot_balances`). La o [recepție pe factură repartizată](supabase/migrations/20261216110000_lot_receipts.sql), cheia este perechea NIR și linie. Codul tipărit se poate repeta. Un [transfer](supabase/migrations/20261216120000_lot_transfers.sql) păstrează ID-ul lotului și mapează ingredientul de la destinație. Marfa expediată se numără o singură dată în tranzit.

Funcția internă `post_lot` actualizează soldul și revizia, scrie mișcarea și menține totalurile în aceeași tranzacție. Un trigger refuză divergența dintre soldul gestiunii și suma loturilor. [Inventarul și pierderile](supabase/migrations/20261216140000_lot_counts.sql) verifică gestiunea, cantitatea, revizia și cheia de cerere. Retrimiterea aceluiași conținut de către același operator este idempotentă.

[Proiecția pentru interfață](supabase/migrations/20261216160000_lot_workspace.sql) cere drept de stoc și verifică separat dreptul la costuri. Soldurile aceluiași lot din alte locații sunt filtrate din nou după accesul la fiecare locație. [Raportarea](supabase/migrations/20261216150000_lot_reporting.sql) separă stocul fizic, cantitatea expirată, marfa în tranzit și consumul.

### Recepții, transferuri și aprovizionare

[Registrul recepțiilor](supabase/migrations/20261216010000_receiving_ledger.sql) păstrează diferențele și mutările de cantități separat de alocarea inițială. [Documentul NIR](supabase/migrations/20261216010100_receipt_documents.sql) păstrează numărul, data, lotul și expirarea la confirmare. [Acțiunile de recepție](supabase/migrations/20261216010200_receiving_actions.sql) înregistrează diferențe, închideri, transferuri ale restului și retururi. Documentul storno se înregistrează manual sau se precompletează dintr-o [notă de credit UBL 381](src/features/inventory/invoices/creditNote.ts) în RON, în XML sau ZIP. Înainte de confirmare se verifică referința, furnizorul, corespondența liniilor și valoarea netă. Semnătura nu este validată. Numai returul fizic scade stocul.

[Gestiunile](supabase/migrations/20261216020000_stock_stores.sql) separă bucătăria și barul și permit un depozit central opțional. [Transferurile](supabase/migrations/20261216020100_stock_transfers.sql) înregistrează expedierea, primirea, refuzul sau stornarea, cu stocul în tranzit atribuit sursei până la primire. Transferurile între locații cer aceeași firmă. Reluarea unei cereri identice folosește cheia inițială.

[Aprovizionarea](supabase/migrations/20261216030000_procurement.sql) păstrează furnizorii, comenzile și legătura lor cu livrările. Prețurile sunt vizibile cu permisiunea de costuri. Necesarul acoperă pragul plus șapte zile de consum mediu din ultimele 30 de zile. Din această valoare se scad stocul utilizabil și cantitățile așteptate. Pentru fiecare ingredient dintr-o comandă asociată unei livrări se ia maximul celor două resturi, astfel încât marfa comună să fie numărată o singură dată. `ingredient_usage` păstrează consumul pe ingredient și linie de comandă la momentul acceptării. Mișcările istorice fără clasificare nu sunt reconstruite. Comanda poate fi tipărită sau pregătită într-un client de e-mail, unde utilizatorul inițiază trimiterea.

Fiecare pierdere se înregistrează pe lot cu autor și motiv. [Centralizatorul](supabase/migrations/20261216040100_operations_overview.sql) compară locațiile autorizate pentru rapoarte pe același interval. Stocul curent și marfa în tranzit sunt numărate o singură dată. Costurile necunoscute rămân distincte de zero, iar marja cere acces atât la costuri, cât și la date financiare.

Rapoartele folosesc vizite închise și ziua locală. Marja include doar produsele cu rețetă și cost cunoscut la acceptare. Exportul POS folosește data închiderii, iar exportul PMS data plății pe cameră. Livrările importate intră direct în fluxul de pregătire și consum.

## Cum adaugi o funcționalitate

Pentru o proprietate nouă a produsului, începe cu o migrare și limitele de acces. Aplică migrarea local, rulează `npm run db:types` și actualizează proiecția din `menu/api.ts`, formularul, comparația la conflict și afișarea. Verifică separat proprietarul, alt cont și clientul anonim, apoi reîncarcă adresa din QR.
