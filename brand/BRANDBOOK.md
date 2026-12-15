# dinevo.ro · Ghid de identitate

**Ediția 01 · 15 decembrie 2026**

[Deschide ghidul vizual](index.html) · [PDF cu 13 planșe](dinevo.ro.pdf) · [Probă A6](suport-qr.pdf) · [Fișiere grafice](assets/) · [Stiluri pentru platformă](tokens.css)

![dinevo.ro](assets/dinevo.svg)

## Tot restaurantul, cap la cap.

Oaspetele de la masa 4 întreabă dacă mai este supă. Ospătarul are nevoie de un răspuns din bucătărie. La sfârșitul turei, responsabilul de gestiune vrea să compare consumul cu ce a rămas în stoc. Fiecare vede altă parte din munca aceluiași restaurant.

**dinevo.ro este o singură platformă pentru restaurante.** Leagă munca oamenilor din sală, de la bar și din room service de rezervări, comenzi, bucătărie, stocuri și gestiune. Principiul de proiectare este simplu. Când sarcina trece de la un coleg la altul, detaliul care contează rămâne la vedere.

- **La rezervare** contează ora, numărul de persoane și locul.
- **În sală, la bar și în cameră** contează cine a cerut servirea și cine o preia. Afișează punctul de servire chiar dacă oaspetele nu are cont.
- **În bucătărie** păstrează numărul comenzii, cantitatea și locul de livrare.
- **În gestiune** arată ingredientul, unitatea și momentul măsurării. Distinge stocul calculat de cel observat la inventar.

### Ce putem spune despre produs

| Context | Formulare |
| --- | --- |
| Semnătură de comunicare | **Tot restaurantul, cap la cap.** |
| Prezentarea viziunii | „Construim dinevo.ro ca să poți urmări o tură întreagă, de la prima rezervare până la inventar.” |
| Invitație la o demonstrație a aplicației locale | „Schimbă prețul în meniu, apoi scanează același cod. Vezi cum preia echipa o cerere de la masă.” |
| Exemplu de concept | „Două supe pentru masa 4. Bucătăria vede comanda 26, iar la inventar echipa verifică ce cantitate de roșii a rămas.” |

La data ediției, aplicația locală include meniul, catalogul, conturile, echipa, punctele QR și cererile de servire. Rezervările, comenzile, bucătăria, stocurile și gestiunea sunt **direcția de produs**. Marchează drept concept machetele care le prezintă. Separă explicit chemarea personalului de plasarea unei comenzi. Vezi [scenariile aplicației](../README.md).

## 1. Numele și relația cu localul

Scrie **dinevo.ro** integral, cu litere mici, inclusiv la începutul propoziției. În texte curente, numele urmează fontul frazei. La citire cu voce tare, spune „dinevo punct ro”. Într-un titlu, pune numele funcției după un punct median, de exemplu „dinevo.ro · Servire”. Evită sufixele comerciale pe funcții. O nouă secțiune primește un nume comun și o intrare în navigare.

| Unde | Ce se vede întâi | Cum apare dinevo.ro |
| --- | --- | --- |
| Prezentare, autentificare, alegerea localului | Platforma | Siglă completă, mesaj scurt, o acțiune |
| Spațiul echipei | Localul activ, rolul și sarcina | Sigla identifică aplicația în antet. Păstrează selectorul localului separat. |
| Meniu pe telefon | Numele, oferta și stilul localului | „Meniu prin dinevo.ro” în subsol, în fontul localului |
| Suport QR | Localul, invitația și codul | Aceeași atribuire discretă. Poate lipsi când spațiul este limitat. |

**Miez** este cafeneaua fictivă folosită în demonstrație. [Floarea](assets/miez.svg), Fraunces, DM Sans, verdele `#164A36`, hârtia `#FCFAF4` și teracota `#AB3E1D` țin de exemplul Miez. Păstrează-le în [stilurile demonstrației](miez.css). Un alt local își aduce numele, imaginile și semnele proprii. Nu transforma floarea într-o pictogramă generală pentru restaurante și nu alătura cele două sigle ca un singur desen.

## 2. Sigla și simbolul

Litera „d” combină o farfurie privită de sus cu cei trei dinți ai unei furculițe. Forma rotundă revine în cele două litere „o” și în punctul dinainte de „ro”. Punctul lime din versiunea inversă este singurul accent din desenul literelor.

Toate literele sunt desenate în vectori. Fișierele SVG funcționează fără font instalat. Folosește varianta care corespunde suportului.

| Fișier | Utilizare |
| --- | --- |
| [Principală SVG](assets/dinevo.svg) · [PNG transparent](assets/dinevo.png) | Cobalt pe alb sau porțelan. Prima alegere pentru documente și interfață. |
| [Inversă SVG](assets/dinevo-invers.svg) · [PNG transparent](assets/dinevo-invers.png) | Alb cu punct lime, pe cobalt. Pe o pagină albă, previzualizarea poate părea goală. |
| [Neagră](assets/dinevo-negru.svg) · [Albă](assets/dinevo-alb.svg) | Reproducere într-o culoare, pe fond deschis, respectiv închis. |
| [Simbol cobalt](assets/simbol.svg) · [Simbol alb](assets/simbol-alb.svg) | Spațiu restrâns în care numele întreg este deja cunoscut. |
| [Pictogramă SVG](assets/icoana.svg) · [PNG de 512 px](assets/icoana.png) | Avatar sau aplicație. Păstrează fundalul lime și marginea interioară. |

**Proporții.** Sigla are 595 × 104 unități. Diametrul punctului dinainte de „ro” este x = 25. Rezervă pe fiecare latură 2x, adică 50 de unități. La o lățime de 172 px rezultă 14,45 px, pe care îi rotunjim în sus la 15 px. Măsoară de la conturul desenului. Fișierele siglei nu includ spațiul liber.

**Dimensiuni minime propuse.** Pentru sigla completă folosește 144 px sau 32 mm lățime. Pentru simbol, 24 px sau 6 mm înălțime și un spațiu liber de un sfert din înălțime. Sub limita siglei complete, treci la simbol dacă numele este cunoscut. Într-un text îngust poți scrie simplu „dinevo.ro”. Ambele exporturi PNG ale siglei au 2380 × 416 px.

Păstrează desenul și raportul dintre laturi. Evită desenarea din tastatură, colorarea separată a lui „ro”, umbrele, deformarea, plasarea direct peste o fotografie încărcată și inserarea în centrul unui QR. În HTML, folosește `alt="dinevo.ro"` când imaginea poartă singură numele. Lângă același nume scris vizibil, folosește `alt=""`.

## 3. Culoare și contrast

Pe un ecran de lucru predomină albul și porțelanul. Cerneala păstrează textul lizibil, iar cobaltul indică acțiunea principală. Lime și caisă punctează o ilustrație sau un mesaj de prezentare. Folosește cuvinte și, unde ajută, o pictogramă pentru stări.

| Culoare | Valoare sRGB | Rol | Contrast verificat |
| --- | --- | --- | --- |
| Cobalt | `#2939CB` | Siglă, acțiune, focus | Alb pe cobalt 8,26:1 · cobalt pe porțelan 7,76:1 |
| Cerneală | `#171B36` | Text și titluri | Pe alb 16,85:1 · pe porțelan 15,82:1 |
| Porțelan | `#F9F8F1` | Fundal cald | Pe cobalt 7,76:1 |
| Alb | `#FFFFFF` | Câmpuri și suprafețe | Pe cerneală 16,85:1 |
| Lime | `#E2F875` | Accent, focus invers | Cu cobalt 7,05:1 · cu cerneală 14,37:1 |
| Caisă | `#FF8963` | Accent în ilustrații | Cu cerneală 7,23:1 |
| Cobalt închis | `#1D299F` | Acțiune la trecerea cursorului | Alb pe cobalt închis 11,23:1 |
| Text secundar | `#565C73` | Ora, porția, descrierea | Pe alb 6,62:1 · pe porțelan 6,21:1 |
| Confirmare | `#126448` | Acțiune confirmată | Pe alb 7,14:1 · pe porțelan 6,70:1 |
| Eroare | `#AD2835` | Situație și remediu | Pe alb 6,71:1 · pe porțelan 6,30:1 |
| Contur | `#84879A` | Delimitări esențiale | Pe alb 3,55:1 · pe porțelan 3,34:1 |

Textul obișnuit păstrează minimum 4,5:1, contururile esențiale minimum 3:1. Nu pune text alb pe lime sau caisă. Rezervă `#DFE0E9` pentru separatoare decorative. Evită transparența pe text și verifică din nou contrastul dacă schimbi fundalul.

Rulează `node verifica-contrast.mjs` din acest dosar. [Testul](verifica-contrast.mjs) citește culorile din [tokens.css](tokens.css), calculează luminanța relativă sRGB și compară 19 perechi înainte de rotunjire. Verificarea privește perechile declarate, fără a evalua accesibilitatea întregii aplicații.

## 4. Tipografie și compoziție

Platforma folosește **Onest**, font variabil cu litere latine și extensiile necesare limbii române. Verifică „Ăă Ââ Îî Șș Țț”. Înlocuitori de sistem în ordine sunt Segoe UI, Arial și familia generică sans-serif.

| Rol | Greutate | Corp / interlinie | Exemplu |
| --- | ---: | --- | --- |
| Afiș | 750 | 64 / 67 px, până la 36 / 38 px pe mobil | Tot restaurantul, cap la cap. |
| Titlu de ecran | 700 | 32 / 37 px | Cereri de servire |
| Text sau câmp | 450 | 16 / 24 px | Poți chema personalul direct din meniu. |
| Acțiune | 650 | 16 / 20 px | Salvează modificările |
| Detaliu | 550 | 14 / 20 px | 18:05 · Preluată de tine |

Folosește majusculă doar la începutul etichetelor și la nume proprii. Păstrează diacriticele și în titlurile scurte. În tabele aliniază sumele la dreapta și folosește `font-variant-numeric: tabular-nums`. Scrie „17,50 lei”, „180 ml”, „1,50 kg” și „18:05”. Ține unitatea lângă valoare printr-un spațiu inseparabil.

- **Ritm.** Lucrează în pași de 4 px. Lasă 8 px între elemente asociate, 16 px în jurul unui grup și 24–32 px între secțiuni.
- **Controale.** Țintă de minimum 48 × 48 px, rază de 10 px. Pentru focus folosește o linie de 3 px la 3 px distanță, cobalt pe fundal deschis și lime pe cobalt. Păstrează focusul vizibil și când navighezi doar cu tastatura.
- **Ecran îngust.** Lasă numele să curgă pe două rânduri. Mută acțiunea înainte să tai prețul sau locul. La 320 px verifică nume lungi, produs fără fotografie și stare de epuizare.
- **Mișcare.** Pentru răspunsul unui control folosește 160 ms cu încetinire la final. Respectă preferința pentru mișcare redusă.

### Folosirea stilurilor

Încarcă [tokens.css](tokens.css) o singură dată. Variabilele cu prefixul `--dv-` sunt disponibile pe un container cu clasa `dv` sau atributul `data-brand="dinevo.ro"`. Păstrează calea relativă către [fonts/](fonts/). Aplică fontul și culorile doar în zona platformei.

```css
.dv .cereri {
  color: var(--dv-text);
  background: var(--dv-surface);
  font: var(--dv-body);
}
.dv .cereri button {
  min-height: var(--dv-target);
  min-width: var(--dv-target);
  padding: .75rem 1.25rem;
  border: 0;
  border-radius: var(--dv-radius);
  background: var(--dv-action);
  color: var(--dv-on-action);
  font: var(--dv-control);
  transition: background-color var(--dv-motion);
}
.dv .cereri button:hover { background: var(--dv-action-hover); }
.dv .cereri button:focus-visible {
  outline: var(--dv-focus);
  outline-offset: var(--dv-focus-offset);
}
```

## 5. Voce și exemple de interfață

**Vorbim ca un coleg atent.** Adresează-te direct, la persoana a doua singular. Numește locul sau obiectul, spune ce se știe și oferă un pas concret. Într-un buton folosește un verb. Când apare o problemă, lasă persoanei o cale de a continua fără să piardă ce a scris.

| Situație | Text recomandat | Ce evităm |
| --- | --- | --- |
| Oaspete la masă | „Masa 4” · „Cheamă personalul” | „Trimite solicitarea de asistență” |
| După trimitere | „Cerere trimisă” → „Cerere preluată” → „Cerere încheiată” | „Venim imediat” sau minute neverificate |
| Ospătar la bar | „Bar · În așteptare” · „Preia” | Mesaj generic fără loc |
| Room service | „Camera 12 · Preluată de tine” · „Încheie” | Afișarea numelui oaspetelui când numărul camerei ajunge |
| Cererea unui coleg | „Preluată de un coleg” | O a doua acțiune „Preia” |
| Salvare fără confirmare | „Nu am putut confirma salvarea. Reîncarcă lista ca să verifici prețul.” | „Salvează din nou” înainte de verificare |
| Conflict la editare | „Prețul s-a schimbat între timp. Verifică valoarea nouă.” · „Actualizează formularul” | Codul tehnic al erorii în locul explicației |
| Listă goală | „Nicio cerere în așteptare. Solicitările noi apar aici automat.” | Starea de listă goală afișată în timpul unei erori |
| Bucătărie, concept | „Masa 4 · Comanda 26 · 2 × Supă de roșii” · „Marchează ca gata” | Schimbarea numărului comenzii între ecrane |
| Inventar, concept | „Roșii · Stoc calculat 1,50 kg · Stoc cântărit 1,40 kg” | Un semn de exclamare fără cantități |

În [macheta de servire](index.html#servire), ospătarul de la Hotel Luncă vede butonul cobalt „Preia” pentru masa 4, conturul „Încheie” pentru cererea proprie de la bar și doar starea pentru camera preluată de un coleg. Hotel Luncă este un exemplu fictiv. La schimbarea localului, arată rolul activ și acțiunile permise acolo.

În [macheta de meniu](index.html#meniu), Miez oferă Cappuccino, 180 ml, la 16 lei. „Epuizat” rămâne scris lângă croasantul cu unt. Meniul general arată oferta. La deschiderea unui cod de servire valid, localul poate afișa punctul și acțiunea „Cheamă personalul”. Simpla scanare nu confirmă prezența fizică.

## 6. Ilustrații și fotografie

[Servire](assets/servire.svg) · [Bar](assets/bar.svg) · [Bucătărie](assets/bucatarie.svg) · [Bon de comandă](assets/bon.svg)

Pornește de la un gest sau un obiect recunoscut dintr-o privire. Pe un pătrat de 360 de unități, folosește un contur cobalt de 7 unități, cu îmbinări rotunjite. Reia cercul din siglă în mânerul capacului, măslină, roșie sau bifă. Alege o singură scenă pentru o copertă ori o stare goală. Mâna cu tava se aliniază la dreapta și jos pe cobalt. Celelalte trei desene pot fi centrate pe porțelan, caisă sau lime.

În meniu fotografiază preparatul real, în lumină difuză, cu porția și garnitura pe care le primește clientul. Menține unghiul în interiorul categoriei. Păstrează numele și prețul pe fundal uniform, în afara imaginii. Dacă fotografia lipsește, păstrează rândul de text.

## 7. Suportul QR

[Deschide proba editabilă](suport-qr.html) · [Tipărește proba A6](suport-qr.pdf) · [Cod vectorial Miez](assets/qr-miez.svg)

**Probă pentru meniul general, cu adresă temporară.** Codul conține `https://qr-menu-community.able-coot-3003.chatgpt.site/m/miez`. Numele platformei nu stabilește automat adresa publică a unui meniu. Nu folosi această probă pentru tiraj permanent.

1. Alege meniul general sau punctul de servire. Pentru punct, exportă din aplicație codul asociat și scrie locul vizibil. Exemple de text sunt „Masa 4 · Scanează pentru meniu și servire”, „Bar · Cheamă personalul” și „Camera 12 · Cere servire în cameră”.
2. Înlocuiește codul din șablon cu SVG-ul destinației stabile. Actualizează numele, semnul, descrierea accesibilă și alternativa oferită celor care nu pot scana. Elimină mențiunea de probă doar din copia pentru producție.
3. Păstrează codul pătrat, negru pe alb, cu o zonă liberă de cel puțin patru module pe fiecare latură. În exemplarul A6, codul de versiune 5 cu corecție Q are 37 × 37 module, plus marginea albă. Ansamblul măsoară 45 × 45 mm. Nu lipi elemente grafice în zona liberă.
4. Tipărește la dimensiune reală, pe suport mat, cu fundalurile activate și fără antetele browserului. A6 înseamnă 105 × 148 mm. Verifică pe exemplarul fizic contrastul, reflexiile și lizibilitatea în lumina localului. Scanează cu camera telefonului și compară localul și punctul afișat cu cele de pe suport.

## 8. Fișiere și verificare

Deschide [index.html](index.html) direct în browser, păstrând dosarele alături. Coperta duce la cuprins. Sigla din antetul capitolelor revine la cuprins. La final găsești legături către active. [PDF-ul](dinevo.ro.pdf) poate circula separat. Pentru a-l regenera din HTML, folosește în Chromium opțiunea de salvare ca PDF, cu fundaluri, scara 100%, fără margini ori antete și respectând dimensiunea CSS a paginii.

**Surse și licențe.** Sigla și cele patru ilustrații au fost desenate pentru această identitate. Floarea este o copie a semnului Miez din proiect. Subseturile WOFF2 Latin și Latin Ext sunt incluse local, cu licențele SIL Open Font License 1.1 din pachetele Fontsource Variable. Păstrează licențele împreună cu fonturile.

- [Onest](fonts/Onest-OFL.txt) · `@fontsource-variable/onest` 5.3.2 · platformă
- [Fraunces](fonts/fraunces-OFL.txt) · `@fontsource-variable/fraunces` 5.3.2 · Miez
- [DM Sans](fonts/dm-sans-OFL.txt) · `@fontsource-variable/dm-sans` 5.3.1 · Miez

**Verificări locale ale ediției.** Cele 19 perechi au trecut testul de contrast. Ghidul HTML a fost verificat în Chromium între 320 și 1440 px, inclusiv din tastatură. Am revizuit vizual planșele PDF și proba A6 și am decodat QR-ul din fișierul vectorial, din ambele PDF-uri randate și din capturile de ecran. Rămân de încercat tiparul pe suportul final și scanarea cu un telefon fizic.
