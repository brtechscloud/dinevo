# Arhitectura QR Menu Community

Fluxurile sunt organizate pe funcționalități. Componentele se compun de la controale mici la ecrane. Un formular specific produselor rămâne lângă modelul și operațiile sale.

```text
src/
  main.tsx                montare React și ordinea stilurilor globale
  app/
    App.tsx               rutele /, /m/<slug> și /admin
    MenuPage.tsx          compune meniul, filtrarea și comenzile editorului
  features/
    auth/                 sesiune, acces, inițializarea meniului
    menu/                 model, prețuri, filtrare, citire și afișare
    catalog/              formulare, validare și operații de scriere
    qr/                   URL canonic, copiere și export SVG
  shared/
    api/                  clientul Supabase
    ui/                   controale, identitate, dialoguri și feedback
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

Un client anonim citește proiecția publică a meniului prin PostgREST într-o singură cerere cu relațiile `categories` și `products`. Slugul rămâne stabil la redenumire. Poziția schimbă ordinea, iar fotografia demonstrativă urmărește `sample_image`. Fotografiile externe sunt URL-uri HTTPS.

La autentificare, `my_menu_slug` identifică meniul contului. La prima creare, `create_menu` copiază tranzacțional exemplul Miez o singură dată. Proprietarul este derivat din `auth.uid()`. Numele localului din metadatele de înregistrare este doar valoarea inițială.

Schimbările rapide de preț și disponibilitate folosesc PATCH pe coloanele modificate, cu granturi și RLS. Editările structurale folosesc RPC-uri cu verificarea proprietarului și serializare pe rândul localului. Cheile străine împiedică asocierile între localuri. O categorie cu produse nu poate fi ștearsă.

După o scriere confirmată, pagina de administrare reîncarcă proiecția. O eroare de recitire nu repetă scrierea. O pagină publică deja deschisă vede datele noi la reîncărcare. Nu există abonament Realtime.

## Cum adaugi o funcționalitate

Pentru o proprietate nouă a produsului, începe cu o migrare compatibilă și limitele de acces. Actualizează proiecția din `menu/api.ts`, modelul, formularul de catalog și afișarea. Verifică separat proprietarul, alt cont și clientul anonim, apoi reîncarcă adresa din QR.
