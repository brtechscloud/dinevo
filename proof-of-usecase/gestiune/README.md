# Gestiune, aprovizionare și producție

[Indexul funcționalităților](../../technical-debt.md#gestiune) · [Surse și parcursuri](../README.md)

Scenariile pentru dinevo.ro folosesc date fictive de la Miez. Fiecare fișă descrie o funcție propusă și rezultatele pe care echipa trebuie să le poată verifica. Sursele documentează ideea de bază. Criteriile de acceptare aparțin proiectului dinevo.ro.

<!-- cases:start -->

| ID | Funcționalitate | Descriere | Stare |
| --- | --- | --- | --- |
| GES-01 | [Catalog de ingrediente](ges-01-ingrediente.md) | Gestionarul definește ingredientele și unitățile folosite în stocuri, recepții și rețete. | Propus |
| GES-02 | [Conversia ambalajelor](ges-02-ambalaje.md) | Gestionarul convertește cantitățile din ambalajele furnizorilor în unitățile folosite de bucătărie. | Propus |
| GES-03 | [Fișa furnizorului](ges-03-furnizori.md) | Responsabilul de achiziții păstrează produsele, contactele și condițiile de livrare ale fiecărui furnizor. | Funcțional local |
| GES-04 | [Prețuri de achiziție](ges-04-preturi-achizitie.md) | Responsabilul de achiziții compară ultimul cost unitar al ingredientului la fiecare furnizor. | Funcțional local |
| GES-05 | [Praguri de stoc](ges-05-praguri.md) | Gestionarul primește alerte când stocul unui ingredient atinge limita stabilită pentru depozit. | Propus |
| GES-06 | [Propuneri de aprovizionare](ges-06-aprovizionare.md) | Aplicația propune cantitățile de cumpărat ținând cont de stoc și livrările confirmate. | Funcțional local |
| GES-07 | [Comandă către furnizor](ges-07-comanda-furnizor.md) | Responsabilul de achiziții aprobă și transmite furnizorului cantitățile necesare pentru data aleasă. | Parțial |
| GES-08 | [Recepția mărfii](ges-08-receptie.md) | Gestionarul compară marfa livrată cu cea comandată și înregistrează numai cantitățile acceptate. | Funcțional local |
| GES-09 | [Notă de recepție precompletată](ges-09-nir.md) | Aplicația preia liniile facturii furnizorului și pregătește nota de recepție pentru verificare. | Funcțional local |
| GES-10 | [Trasabilitatea loturilor](ges-10-loturi.md) | Gestionarul urmărește fiecare lot de la recepție până la consum sau transfer. | Funcțional local |
| GES-11 | [Termene de valabilitate](ges-11-valabilitate.md) | Gestionarul identifică loturile care se apropie de expirare și verifică stocul rămas. | Funcțional local |
| GES-12 | [Stocuri pe locații](ges-12-stocuri-locatii.md) | Administratorul verifică stocurile pe fiecare locație și depozit la care are acces. | Funcțional local |
| GES-13 | [Transfer între depozite](ges-13-transfer.md) | Gestionarul mută marfa între depozite și verifică soldurile ambelor gestiuni după transfer. | Funcțional local |
| GES-14 | [Fișa de magazie](ges-14-fisa-magazie.md) | Gestionarul verifică intrările, ieșirile și soldul unui ingredient în ordinea operațiunilor. | Parțial |
| GES-15 | [Rețetar pe porții](ges-15-retetar.md) | Bucătarul stabilește ingredientele și cantitățile necesare pentru un număr precis de porții. | Propus |
| GES-16 | [Cost de producție pe porție](ges-16-cost-productie.md) | Administratorul calculează costul ingredientelor pentru fiecare porție pe baza rețetei și prețurilor de achiziție. | Propus |
| GES-17 | [Necesar de materii prime](ges-17-necesar-productie.md) | Bucătarul calculează cantitățile lipsă înainte de a porni producția pentru tura următoare. | Propus |
| GES-18 | [Producție de semipreparate](ges-18-semipreparate.md) | Bucătarul transformă ingredientele consumate în stoc de semipreparate utilizabile în alte rețete. | Propus |
| GES-19 | [Randament de producție](ges-19-randament.md) | Bucătarul compară cantitatea obținută efectiv cu randamentul prevăzut în rețeta de producție. | Propus |
| GES-20 | [Consum automat din rețetă](ges-20-consum-automat.md) | Aplicația scade din stoc ingredientele aferente porțiilor vândute după confirmarea plății integrale. | Propus |
| GES-21 | [Pierderi și risipă](ges-21-pierderi.md) | Gestionarul înregistrează cantitatea pierdută, lotul afectat și motivul scoaterii din stoc. | Funcțional local |
| GES-22 | [Inventar fizic](ges-22-inventar.md) | Gestionarul compară cantitățile numărate cu soldurile înregistrate și verifică diferențele înaintea ajustării. | Funcțional local |
| GES-23 | [Retur către furnizor](ges-23-retur-furnizor.md) | Gestionarul returnează marfa necorespunzătoare și leagă cantitatea restituită de recepția inițială. | Funcțional local |

<!-- cases:end -->
