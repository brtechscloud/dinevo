# Ghid de lucru pentru QR Menu

Dezvoltă o singură aplicație în acest depozit privat. Păstrează toate funcțiile și un singur model de identitate. Publicarea unei ediții reduse se decide ulterior.

Citește [README](README.md), [arhitectura](ARCHITECTURE.md) și [ghidul vizual](DESIGN.md). Verifică `git status --short --branch` înainte să editezi. Păstrează modificările existente ale celorlalți contributori.

## Organizarea codului

- Pentru servire, folosește `team` pentru personal și puncte QR, `guest` pentru parcursul clientului și `service` pentru coada personalului. Expune numai schema `public` prin PostgREST. Verifică rolurile per local și pentru fiecare operațiune.

- În `src/features/`, pune autentificarea în `auth`, citirea și căutarea în `menu`, administrarea în `catalog` și generarea codului în `qr`. Ține cererile de date lângă funcția care le folosește.
- Reutilizează clientul Supabase din `src/shared/api/`, componentele din `src/shared/ui/` și variabilele din `src/styles/tokens.css`. Păstrează textele interfeței în română, cu diacritice.
- Păstrează adresa `/m/<slug>` la redenumirea localului și la editarea catalogului. Stochează prețurile în bani întregi și afișează-le în lei.
- Pentru schimbări de schemă sau permisiuni, adaugă o migrare în `supabase/migrations/`. Păstrează datele existente și verifică atât o bază nouă, cât și trecerea de la versiunea precedentă.
- După migrarea locală, regenerează contractul cu `npm run db:types`. Versiunea din `src/shared/api/database.types.ts` face parte din surse. Folosește `catalogFor` cu versiunea văzută de proprietar. Nu retrimite automat o scriere după conflict sau după pierderea confirmării.
- Autorizează scrierile în PostgreSQL pe baza sesiunii. Păstrează `qr_menu_internal` în afara schemelor expuse. Folosește doar cheia publicabilă în browser.

## Verificare

1. La prima rulare sau după schimbarea dependențelor, instalează pachetele cu `npm ci`. Pornește aplicația conform [instrucțiunilor locale](README.md#pornire-locală) și verifică separat `npm run build`.
2. Verifică fluxul modificat în browser pe ecran îngust și pe desktop. Pentru schimbări de interfață, verifică și navigarea din tastatură, revenirea focusului din dialoguri și mesajele de eroare.
3. Pentru scrieri, verifică în două sesiuni că proprietarul poate salva, iar clientul vede rezultatul după reîncărcarea aceluiași URL. Pentru modificări de acces, verifică prin API că utilizatorul anonim și alt proprietar nu pot schimba datele localului sau exemplul Miez.
4. Rulează `npm run db:types:check` cu baza locală actualizată când schimbi contractul. Verifică [scenariul în două file](README.md#două-file-editează-același-meniu) pentru scrierile de catalog.
5. Actualizează documentația afectată și precizează ce ai verificat, ce s-a observat și ce a rămas neverificat. Distinge emularea mobilă de o scanare pe telefon fizic. Pentru o sarcină din [datoria tehnică](technical-debt/README.md), actualizează fișa și indexul.

Folosește date fictive. Exclude secretele, datele personale, adresele rețelei locale și fișierele generate. Lucrează local dacă cererea nu include explicit o operațiune externă.
