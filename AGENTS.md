# Ghid de lucru pentru dinevo.ro

Dezvoltă aici aplicația completă dinevo.ro. Organizează funcțiile pe fluxuri HoReCa și folosește același model de identitate pentru toate rolurile. Verifică accesul în contextul localului selectat.

Citește [README](README.md), [arhitectura](ARCHITECTURE.md) și [ghidul vizual](DESIGN.md). Verifică `git status --short --branch` înainte să editezi. Păstrează modificările existente ale celorlalți contributori.

Pentru o funcționalitate, pornește din [inventarul produsului](technical-debt.md). Modifică numai [fișa de utilizare](proof-of-usecase/README.md) și păstrează ID-ul stabil. După verificarea rezultatului observabil, actualizează starea și rulează `npm run cases:index`, apoi `npm run cases:check`.

## Git și calitatea codului

- Folosește un branch și un worktree dedicate fiecărei funcționalități. Verifică `git worktree list` înainte să creezi unul nou. Refolosește worktree-ul aceleiași funcționalități și lasă intacte schimbările din celelalte.
- Păstrează `main` compilabil. Înainte de integrare, verifică în worktree-ul funcționalității rezultatul combinat cu versiunea curentă din `main`. Integrează numai după ce `npm run build` și verificările relevante trec.
- Fă commituri atomice, fiecare cu o singură responsabilitate. Include în același commit o migrare și modificările aferente ale contractului TypeScript. Verifică `git diff --cached` și `git diff --cached --check` înainte de commit, apoi `git status --short --branch`.
- Ține sursele 3D, randările și arhivele de livrare în afara depozitului aplicației. Include doar resursele folosite direct de aplicație sau documentație. Păstrează în Git contractele și indexurile generate pe care proiectul le verifică explicit.
- La configurarea [ESLint](technical-debt/08-lint.md), aplică regulile de import de mai jos. Folosește EditorConfig pentru convențiile de bază și Prettier pentru formatare. Limitează verificările pre-commit de lint și formatare la fișierele pregătite pentru commit. Până la configurarea acestor verificări, controlează manual importurile și formatarea în diff.

## Organizarea codului

- Folosește `index.ts` în principal pentru exporturile publice explicite ale modulului. Pune componentele, hook-urile și logica în fișiere cu nume descriptive. Evită reexporturile globale și dependențele circulare.
- Între funcționalități, importă prin API-ul public al modulului. Evită importurile directe din implementarea internă sau din CSS-ul altei funcționalități. `src/app/` compune modulele, iar `src/shared/` rămâne independent de `app` și `features`.

- În `src/features/`, pune autentificarea în `auth`, citirea și căutarea în `menu`, administrarea în `catalog` și generarea codului în `qr`. Ține cererile de date lângă funcția care le folosește.
- Pentru servire, folosește `team` pentru personal și puncte QR, `guest` pentru parcursul clientului și `service` pentru coada personalului. Expune numai schema `public` prin PostgREST.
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

Folosește date fictive. Exclude secretele, datele personale, adresele rețelei locale, cache-urile și rezultatele locale de build. Lucrează local dacă cererea nu include explicit o operațiune externă.
