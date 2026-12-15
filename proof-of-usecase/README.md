# dinevo.ro · Scenarii de utilizare

[Toate funcționalitățile și starea lor](../technical-debt.md) · [Cum rulezi aplicația](../README.md#pornire-locală)

Fiecare fișă descrie o singură acțiune, persoana care o inițiază și ce trebuie să poată verifica. Datele de probă sunt fictive. Într-un test complet se păstrează același local, aceeași vizită și aceleași valori între pași.

Pentru o funcție nouă, urmează [modelul unei fișe](sala/sal-15-ocupare.md). Păstrează ID-ul unic în titlu și în numele fișierului. Primul paragraf are 10–15 cuvinte. Din rădăcina aplicației, `npm run cases:index` reface tabelele din fișe, iar `npm run cases:check` verifică structura și sincronizarea fără să scrie pe disc.

## Două probe disponibile local

1. **Schimbarea prețului.** Administratorul [creează localul](echipa/ech-01-cont-local.md) și [modifică prețul unui cappuccino](meniu/men-05-pret-concurent.md) de la 16 la 17,50 lei. Clientul deschide [același meniu prin QR](meniu/men-01-meniu-qr.md) și vede 17,50 lei. Meniul demonstrativ Miez rămâne la 16 lei.
2. **Servirea la masa 4.** Administratorul [invită un ospătar](echipa/ech-03-invitatie.md) și [generează codul mesei](sala/sal-18-qr-punct.md). Doi oaspeți [cheamă personalul](sala/sal-19-chemare.md). Ospătarul [preia și rezolvă o singură solicitare](sala/sal-20-preluare.md). Oaspeții văd starea actualizată.

## Parcursuri propuse pentru restaurant

| Probă | Pași de urmărit | Rezultat de verificat |
| --- | --- | --- |
| O seară cu rezervări | [Rezervare](sala/sal-01-rezervare-online.md) → [combinarea meselor](sala/sal-12-combinare.md) → [sosire](sala/sal-15-ocupare.md) → [eliberare](sala/sal-16-eliberare.md) | Capacitatea este rezervată o singură dată. Scanarea QR nu ocupă masa. |
| Comandă la masă | [Comandă QR](comenzi/com-01-comanda-qr.md) → [stații](comenzi/com-10-statii.md) → [bucătărie](comenzi/com-11-ecran-kds.md) → [anunț în sală](comenzi/com-14-anunt-sala.md) | Barul și bucătăria văd produsele proprii. Ospătarul știe ce poate ridica. |
| Două persoane, o notă | [Nota detaliată](incasari/pos-04-nota-detaliata.md) → [împărțire](incasari/pos-05-impartire-produse.md) → [plăți individuale](incasari/pos-08-plata-individuala.md) → [reconciliere](incasari/pos-21-reconciliere.md) | Plățile confirmate și soldul rămas însumează valoarea notei inclusiv după o reîncercare. |
| Aprovizionare și consum | [Recepție](gestiune/ges-08-receptie.md) → [rețetar](gestiune/ges-15-retetar.md) → [consum](gestiune/ges-20-consum-automat.md) → [inventar](gestiune/ges-22-inventar.md) | Gestionarul poate explica diferența dintre cantitatea recepționată și stocul fizic. |
| Livrare la domiciliu | [Preluare](comenzi/com-16-livrare.md) → [ambalare](comenzi/com-19-ambalare.md) → [curier](comenzi/com-20-curieri.md) → [predare](comenzi/com-23-predare.md) | Echipa distinge o livrare reușită de una pentru care trebuie contactat clientul. |
| Servire la hotel | [Cerere din cameră](sala/sal-21-room-service.md) → [comandă](comenzi/com-24-room-service.md) → [transfer către recepție](comenzi/com-25-pms.md) | Consumația ajunge o singură dată pe sejurul activ al oaspetelui. |
| Închiderea zilei | [Pontaj](echipa/ech-08-pontaj.md) → [închiderea casei](incasari/pos-22-inchidere-casa.md) → [raport](management/rap-15-proceduri.md) → [predarea turei](echipa/ech-10-predare.md) | Responsabilul verifică totalurile și transmite colegilor excepțiile rămase deschise. |

## Cercetare de produs · 15 decembrie 2026

Am grupat funcțiile comune ale celor 17 platforme după acțiunea utilizatorului. Linkurile din prima coloană duc la prezentările furnizorilor. Fișele din ultima coloană descriu criteriile propuse pentru dinevo.ro. O integrare externă necesită o probă separată cu furnizorul.

| Platformă | Funcții descrise public | Exemple de fișe |
| --- | --- | --- |
| [Buono](https://buono.ro/) | Meniu, comenzi, bucătărie și [fidelizare](https://buono.ro/fidelizare) | [COM-01](comenzi/com-01-comanda-qr.md) · [MEN-21](meniu/men-21-fidelizare.md) |
| [inSmart](https://insmart.ro/product/pos) | Încasări POS, [e-Factura](https://insmart.ro/product/e-factura), [asistenți AI](https://insmart.ro/ai) | [POS-02](incasari/pos-02-pos-restaurant.md) · [POS-18](incasari/pos-18-e-factura.md) · [RAP-13](management/rap-13-catalog-ai.md) |
| [REVO](https://revoapp.ro/functionalitati/ecran-bucatarie) | Ecran de bucătărie, comunicare cu sala și [rapoarte](https://revoapp.ro/functionalitati/rapoarte) | [COM-11](comenzi/com-11-ecran-kds.md) · [RAP-01](management/rap-01-vanzari.md) |
| [ModActiv Serve](https://modactiv.ro/serve) | Combinarea meselor, harta sălii și chemarea personalului | [SAL-12](sala/sal-12-combinare.md) · [SAL-19](sala/sal-19-chemare.md) |
| [GoLoko](https://go-loko.ro/) | Imagini generate cu AI și sugestii de produse complementare | [MEN-16](meniu/men-16-imagini-ai.md) · [MEN-18](meniu/men-18-upselling.md) |
| [Bucato](https://bucato.ro/) | Starea meselor și importul meniului din imagini | [SAL-11](sala/sal-11-stare-mese.md) · [MEN-10](meniu/men-10-import-ocr.md) |
| [Menisto](https://menisto.com/ro-ro) | Comenzi, livrare și plată contactless | [COM-16](comenzi/com-16-livrare.md) · [POS-09](incasari/pos-09-contactless.md) |
| [MeniuDigital.ro](https://www.meniudigital.ro/) | Traduceri, alergeni și valori nutriționale | [MEN-11](meniu/men-11-traduceri.md) · [MEN-13](meniu/men-13-alergeni.md) · [MEN-14](meniu/men-14-nutritie.md) |
| [SplitBill](https://www.splitbill.ro/) | Vizualizarea notei, împărțirea consumației și bacșiș | [POS-05](incasari/pos-05-impartire-produse.md) · [POS-12](incasari/pos-12-bacsis.md) |
| [4Restaurants](https://4restaurants.net/ro/servicii/meniu-si-retetare) | Rețete, cost de producție și [aprovizionare](https://4restaurants.net/ro/servicii/stocuri-si-aprovizionare) | [GES-15](gestiune/ges-15-retetar.md) · [GES-16](gestiune/ges-16-cost-productie.md) |
| [VisualTech RMS](https://rms.visualtech.ro/) | Programarea turelor, pontaj și [împărțirea notei pe produse](https://rms.visualtech.ro/plati-pos-restaurant.html) | [ECH-07](echipa/ech-07-ture.md) · [ECH-08](echipa/ech-08-pontaj.md) |
| [DelivCore](https://delivcore.ro/hotel.html) | PMS hotelier, [dispecerat](https://delivcore.ro/dispecerat.html) și [aplicații mobile](https://delivcore.ro/software.html) | [COM-25](comenzi/com-25-pms.md) · [MEN-23](meniu/men-23-aplicatie-mobila.md) |
| [Logik](https://www.logik.ro/solutii/kds-productie.html) | Tichete pe stații și coordonarea felurilor la servire | [COM-10](comenzi/com-10-statii.md) · [COM-13](comenzi/com-13-feluri.md) |
| [FreyaPOS](https://freyapos.ro/solutii/soft-vanzare-si-gestiune-restaurant/) | Materii prime, recepții și gestiune pentru restaurante | [GES-01](gestiune/ges-01-ingrediente.md) · [GES-09](gestiune/ges-09-nir.md) |
| [Expressoft](https://expressoft.ro/gestiune-si-inventar/) | Gestiuni multiple, termene de valabilitate și [comenzi către furnizori](https://expressoft.ro/comenzi-catre-furnizori/) | [GES-11](gestiune/ges-11-valabilitate.md) · [GES-07](gestiune/ges-07-comanda-furnizor.md) |
| [ialoc Business](https://restaurant.ialoc.ro/management-rezervari-restaurant/) | Rezervări online, centralizarea canalelor și optimizarea ocupării | [SAL-03](sala/sal-03-website.md) · [SAL-13](sala/sal-13-optimizare.md) |
| [Mindloop](https://www.mindloop.ro/restaurant/) | Agent vocal pentru rezervări și solicitări din cameră | [SAL-05](sala/sal-05-agent-vocal.md) · [SAL-21](sala/sal-21-room-service.md) |

[Recomandările AI după preferințe](meniu/men-17-recomandari-ai.md) provin din cerința de produs. Fișele marcate „Ipoteză de produs” descriu soluții de validat direct într-un local. Pentru plăți, fiscalizare, facturare și sisteme hoteliere folosim date și servicii de test în scenariile propuse.
