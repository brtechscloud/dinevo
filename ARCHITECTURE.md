# Arhitectura dinevo.ro

Fluxurile sunt organizate pe funcționalități. Componentele se compun de la controale mici la ecrane. Un formular specific produselor rămâne lângă modelul și operațiile sale.

```text
src/
  main.tsx                montare React și ordinea stilurilor globale
  app/
    App.tsx               rutele /, /m/<slug>, /admin și /servire
    ServicePage.tsx       cont, local activ, interfața echipei
    sections.tsx          navigare pe roluri și încărcare la cerere
    MenuPage.tsx          compune meniul, filtrarea și comenzile editorului
  features/
    auth/                 sesiune, acces, inițializarea meniului
    menu/                 model, prețuri, filtrare, citire și afișare
    catalog/              formulare, validare și operații de scriere
    qr/                   URL canonic, copiere și export SVG
    team/                 invitații, ture și acces în echipă
    floor/                zone, puncte QR, vizite, PIN și repartizare
      layout/             spații, niveluri, geometrie, editor și plan operațional
    booking/              solicitări publice, urmărire și timp local
    reservations/         agendă, disponibilitate, confirmare și sosire
    guest/                solicitarea de servire și starea ei
    service/              coadă, notificări, sincronizarea localului
    ordering/             participare, coș și nota oaspetelui
    orders/               produse, opțiuni, stații, pregătire și încasări
    inventory/            ingrediente, rețete, consum, achiziții și recepție
    insights/             clienți, fidelitate, istoric, marjă și timpi
    integrations/         import livrări, export POS și PMS
  shared/
    api/                  clientul Supabase și tipurile schemei publice
    ui/                   controale, identitate, dialoguri și feedback
    workspace.ts          datele localului și contractul ecranelor interne
  styles/                 tokeni, bază și reguli UI comune
supabase/migrations/      schema, RPC, granturi și politici RLS
```

## Convenții

- `app` compune funcționalități și deține starea comună ecranului. Editorul, autentificarea și exportul QR se încarcă la cerere prin `React.lazy`.
- `features/*/api.ts` conține operațiile Supabase. Hook-urile coordonează sesiunea și citirile anulabile. Funcțiile pure de filtrare și conversie lei–bani se află în [model](src/features/menu/model.ts).
- `catalog` consumă tipurile din `menu/model`. Meniul de citire primește opțional o comandă de editare și rămâne independent de formulare. `shared` nu importă din `features` sau `app`.
- Un control ca `IconButton` este o primitivă. `Dialog` îl compune cu gestiunea focusului și închiderea nativă. `ProductCard`, `CategoryFilter` și `ProductForm` au sens în domeniul meniului. Extragem o primitivă când există utilizări comune concrete.
- Stilurile de funcționalitate folosesc [tokenii semantici](src/styles/tokens.css). [Ghidul vizual](DESIGN.md) descrie ierarhia, stările și variațiile responsive.

## Fluxul datelor

Un client anonim citește proiecția publică a meniului prin PostgREST într-o singură cerere cu `revision` și relațiile `categories` și `products`. Slugul rămâne stabil la redenumire. Poziția schimbă ordinea, iar fotografia demonstrativă urmărește `sample_image`. Fotografiile externe sunt URL-uri HTTPS.

La autentificare, `my_menu_slug` identifică meniul contului. La prima creare, `create_menu` copiază tranzacțional exemplul Miez o singură dată. Proprietarul este derivat din `auth.uid()`. Numele localului din metadatele de înregistrare este doar valoarea inițială.

## Locație, spații și rezervări

Locația rămâne limita de acces a echipei. [Planul](src/features/floor/layout/types.ts) este un document JSONB versionat per locație. Fiecare nivel aparține unui spațiu. Pozițiile folosesc centimetri întregi și identificatori stabili din `qr_service.points`. Un punct apare cel mult o dată pe plan și poate exista fără poziție. Identitatea, QR-ul, zona de servire, capacitatea și vizitele sunt independente de desen.

[Editorul](src/features/floor/layout/usePlan.ts) păstrează schița în filă și trimite versiunea citită la salvare. [Geometria](src/features/floor/layout/geometry.ts) verifică în client conturul, pereții, ușile și suprapunerile. [PostgreSQL](supabase/migrations/20261215180000_layout.sql) verifică accesul, versiunea, structura și apartenența punctelor. Panoul cere planul la schimbarea versiunii, separat de ocuparea curentă.

[Cererea publică](supabase/migrations/20261215181000_reservations.sql) selectează un spațiu și un tip. Oaspetele primește starea printr-o cheie aleatoare păstrată în browser. Serverul stochează hashul acesteia și exclude datele de contact din răspunsul public. Confirmarea atribuie un singur punct. O constrângere de excludere GiST aplică intervale `[sosire, plecare)` pentru rezervările confirmate și în curs. Orele sunt interpretate în `Europe/Bucharest` și stocate ca `timestamptz`.

[Deschiderea unei vizite](supabase/migrations/20261215182000_walk_ins.sql) fără rezervare verifică dacă punctul este rezervat acum. Înregistrarea sosirii și deschiderea vizitei sunt atomice. [Reorganizarea spațiilor](supabase/migrations/20261215183000_booking_layout.sql) păstrează punctele cu rezervări active sau viitoare în spațiul alocat. Personalul poate realoca o cerere dacă spațiul inițial nu mai are un punct de același tip cu capacitatea necesară.

## Contractul pentru scrieri

[Clientul](src/shared/api/supabase.ts) folosește tipurile extrase din schema publică. `Menu`, `Category` și `Product` se deduc din rezultatul [interogării de citire](src/features/menu/api.ts). Astfel, formularul vede doar coloanele selectate. Autorizațiile rămân în PostgreSQL.

Toate cele șapte operații de catalog folosesc [RPC-uri cu versiune](supabase/migrations/20261215000300_catalog_revision.sql), inclusiv pentru preț sau disponibilitate. Fiecare formular păstrează meniul pe care l-a văzut proprietarul. [catalogFor](src/features/catalog/api.ts) trimite `expected_revision` din acel meniu. Adăugarea omite ID-ul obiectului nou. La salvarea unui produs, omiterea adresei fotografiei înseamnă eliminarea adresei externe.

PostgreSQL blochează rândul meniului proprietarului și înlocuiește versiunea doar dacă ea corespunde. Modificarea și versiunea se confirmă împreună. Orice eroare anulează ambele schimbări. Nu există drept de PATCH direct pe produse. Cheile străine împiedică asocierile între localuri și ștergerea unei categorii cu produse.

Versiunea este comună întregului catalog. Un proprietar care editează două produse diferite în paralel poate primi un conflict. Astfel sunt protejate și operațiile care schimbă mai multe rânduri, precum reordonarea. Versiunea este publică și nu acordă acces la scriere.

## Recuperarea în editor

| Situație | Comportament |
|---|---|
| Salvare confirmată | Editorul închide dialogul și recitește lista. Până la succes, editarea rămâne blocată. La eșec, lista anterioară rămâne vizibilă cu un avertisment și un buton care repetă citirea. |
| Versiune veche, HTTP 409 | Formularul păstrează ce a scris proprietarul. După compararea valorilor, „Actualizează formularul” preia datele noi pentru câmpurile nemodificate. Salvarea cere încă o acțiune explicită. |
| [Element indisponibil, HTTP 404](supabase/migrations/20261215000400_missing_items.sql) | Un ID absent și unul din alt meniu au același răspuns. Un produs șters între timp nu este recreat din formularul vechi. |
| Confirmare lipsă sau conexiune întreruptă | Editorul recitește meniul. Dacă citirea eșuează, formularul rămâne deschis. Reîncercarea repetă doar citirea. |

Meniul public se actualizează la reîncărcare. Echipa folosește un singur abonament Realtime pentru localul activ. Publicația emite doar identificatorul localului și o versiune aleatorie. RLS limitează accesul la echipă. La schimbare, panoul și modulul activ recitesc datele prin RPC. La întrerupere, sincronizarea periodică preia actualizările.

## Identitate și servire

Un cont Supabase Auth poate avea roluri diferite în localuri diferite. Un vizitator anonim nu are cont. Utilizatorul autentificat poate fi client fără să dețină un local. `menus.owner_id` stabilește administratorul, iar `qr_service.staff` leagă angajații de local. Operarea catalogului rămâne rezervată administratorului. Funcțiile SQL verifică permisiunile din sesiune, independent de opțiunile afișate în interfață.

Linkul general este `/m/<slug>`. Un punct adaugă parametrul `?point=<uuid>`. API-ul de citire a catalogului nu enumeră punctele. Verificarea unui punct întoarce eticheta și starea ocupării. Oaspetele poate cere servire înainte de a primi PIN-ul.

Tranzițiile permise sunt `pending → accepted → done`. PostgreSQL serializează cererile pentru același punct și validează preluarea concurentă. Retragerea accesului unui ospătar eliberează cererile preluate de el. Clientul păstrează în `sessionStorage` identificatorul cererii active.

## De la vizită la închidere

1. Un punct are cel mult o vizită deschisă. PIN-ul temporar permite asocierea la vizită a unei chei aleatorii create în browser. Serverul păstrează doar hashul cheii. Pentru oaspetele autentificat validează și contul.
2. Fiecare oaspete editează propriile linii. La trimitere, PostgreSQL compară coșul afișat cu cel curent și verifică prețul și disponibilitatea. Comenzile, modificatorii și costul ingredientelor păstrează valorile de la plasare. Aceeași intenție de trimitere sau încasare folosește același identificator la reîncercare.
3. Stația avansează produsul prin `queued → preparing → ready → served`. Nota însumează produsele comandate și deduce încasările fără bacșiș. Coșul netrimis, produsele neservite, cererile deschise și soldul pozitiv blochează închiderea.
4. Rapoartele folosesc vizite închise și ziua locală Europe/Bucharest. Marja ține cont doar de produsele cu rețetă și cost cunoscut. Exportul POS folosește data închiderii, iar exportul PMS data înregistrării plății pe cameră. Importul de livrări reutilizează vizita, bucătăria și consumul.

## Cum adaugi o funcționalitate

Pentru o proprietate nouă a produsului, începe cu o migrare și limitele de acces. Aplică migrarea local, rulează `npm run db:types` și actualizează proiecția din `menu/api.ts`, formularul, comparația la conflict și afișarea. Verifică separat proprietarul, alt cont și clientul anonim, apoi reîncarcă adresa din QR.
