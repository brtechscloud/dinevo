# dinevo.ro · Design

[Brandbook-ul dinevo.ro](brand/BRANDBOOK.md) definește marca platformei. Vezi [ghidul vizual](brand/index.html) și [planșele PDF](brand/dinevo.ro.pdf). Ecranele de autentificare și mesajele de încărcare sau eroare folosesc [tokenii platformei](brand/tokens.css) în zona `.dv`. [Brand](src/shared/ui/Brand.tsx) afișează sigla dinevo.ro când nu primește numele unui local.

Miez este tema cafenelei demonstrative. Pe meniul public, identitatea localului apare în antet, iar dinevo.ro semnează în subsol. Numele produsului, prețul și disponibilitatea trebuie să rămână ușor de citit pe telefon, inclusiv fără o fotografie.

## Tokeni

[tokens.css](src/styles/tokens.css) definește tema și variațiile responsive. Folosește rolul vizual din tabel în componente. O schimbare de paletă pornește din tokeni.

| Rol | Tokeni |
|---|---|
| Fundal, text, descrieri, separatoare | `--paper`, `--ink`, `--subtle`, `--line` |
| Acțiune principală și selecție | `--action`, `--on-action`, `--action-hover` |
| Câmpuri și focus | `--surface-field`, `--control-border`, `--control-height`, `--focus-ring` |
| Erori și produse epuizate | `--danger`, `--sold-out-ink`, `--sold-out-surface` |
| Titluri și identitate | Fraunces prin `--serif`, `--type-title`, `--type-heading`, `--type-dialog` |
| Text și controale | DM Sans prin `--sans`, `--type-body`, `--type-control`, `--type-small` |
| Ritm | `--space-1` până la `--space-8`, în pași de 0,25 rem |
| Formă | `--control-radius`, `--radius-photo`, `--radius-dialog`, `--radius-pill` |
| Mișcare | `--duration-control`, `--duration-enter`, `--ease-enter` |

## Compoziție

1. [base.css](src/styles/base.css) aplică regulile documentului și focusul vizibil. [ui.css](src/styles/ui.css) definește controalele și elementele comune.
2. [shared/ui](src/shared/ui) conține primitive precum `IconButton` și compoziții reutilizabile precum `Dialog`. Butonul cu pictogramă primește o etichetă accesibilă. Dialogul primește un titlu cu `id="dialog-title"`.
3. Fiecare funcționalitate își păstrează structura și regulile specifice lângă componente. De exemplu, [ProductCard](src/features/menu/ProductCard.tsx) folosește regulile de listare din [menu.css](src/features/menu/menu.css). Extrage o componentă comună când două ecrane au aceeași nevoie.

## Verificare vizuală

La 820 px și sub acest prag, meniul trece pe o coloană. Verifică la 320 px și pe desktop un nume lung, lipsa imaginii, o porție opțională și starea „Epuizat”. Prețurile folosesc cifre tabulare. Filtrele și comenzile se pot așeza pe mai multe rânduri. Câmpurile păstrează textul la 1 rem, iar animațiile respectă preferința de reducere a mișcării.
