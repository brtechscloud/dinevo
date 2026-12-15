# Ce poți cere în conversație

[Conectare și recepție](README.md) · [Operarea în aplicație](../../docs/operations.md)

Acest inventar urmărește operațiunile din codul versiunii locale. Un instrument poate grupa mai multe gesturi din interfață, de exemplu mutarea și ștergerea în meniu. Înregistrarea contului, autentificarea, încărcarea locală și deconectarea se fac pe pagina privată oferită de `dinevo_session`. Trimiterile și plățile reale către terți rămân în afara aplicației.

## Cont și administrare

| Cine și ce cere | Instrumente |
| --- | --- |
| Oricine · „Cu ce locații pot lucra? Verifică rezultatul ultimei propuneri.” | `dinevo_session`, `action_result`. Doar butonul din aplicație folosește `confirm_action`. |
| Utilizator autentificat · „Creează prima locație din cont.” | `create_menu` |
| Administrator · „Redenumește organizația. Adaugă un bistro cu ecran inițial Comenzi.” | `rename_organization`, `add_location`, `edit_location` |
| Administrator · „Pregătește o invitație. Arată-mi ce invitații mai sunt active. Revocă una. Retrage accesul unui angajat.” | `create_staff_link`, `staff_invites`, `revoke_staff_invite`, `remove_staff`. Codul nou se poate copia o singură dată din pagina locală. Nu se trimit mesaje. |
| Cont cu invitație · „Verifică invitația pe care am introdus-o local. Vreau să apar ca Lia.” | `join_staff` verifică mai întâi locația și expirarea. |
| Echipă · „Cine e în tură? Încep tura la această locație.” | `service_board`, `set_shift`. Ospătarul își schimbă numai tura proprie. Administratorul poate selecta un membru. |

## Meniu, fotografii și plan

| Cine și ce cere | Instrumente |
| --- | --- |
| Oricine · „Arată-mi cafelele disponibile cu preț și suplimente. Generează QR-ul meniului.” | `menu`, `order_options`, `menu_qr` cu PNG și opțional SVG. Pentru QR-ul unui punct folosește și `point_id`. |
| Oricine · „Arată fotografia produsului sau a doua imagine a camerei din planul public.” | `photo` după `product_id` sau `point_ref` public din `reservation_plan`. În echipă, `point_cover` folosește punctul intern. |
| Administrator · „Schimbă Cappuccino la 17,50 lei, păstrează restul. Mută-l primul în categorie.” | `rename_menu`, `save_category`, `save_product`, `organize_menu`. Revizia din `menu` și [catalogFor](../../src/features/catalog/api.ts) protejează editarea concurentă. |
| Administrator · „Adaugă fotografia încărcată local, păstrează fotografiile selectate și schimbă coperta.” | `gallery_for_edit`, apoi `save_product` sau `configure_point` cu `gallery.expected` și lista finală `gallery.items`. Un produs acceptă o imagine, un punct maximum opt. Fotografiile salvate sunt publice. |
| Echipă · „Cum e organizată terasa? Câte locuri avem pe nivel?” | `venue_layout`, `occupancy` și link către plan. |
| Administrator · „Adaugă o masă de patru persoane. Mut-o cu 50 cm la dreapta. Desenează un perete cu ușă.” | `configure_point`, `remove_service_point`, `place_point`, `save_venue_layout`. Schița include spații, niveluri, contur, pereți, uși, repere și puncte. Verifică desenul în ecranul indicat. |
| Administrator · „Trimite cafeaua la bar și adaugă opțiunea lapte vegetal cu 1,50 lei.” | `set_routing` primește lista completă a opțiunilor. Păstrează ID-urile existente. |

## Oaspete anonim sau cu cont

| Cerere | Instrumente |
| --- | --- |
| „Găsește o masă pentru trei mâine la 19. Prefer terasa.” | `reservation_options`, `reservation_plan`, `request_reservation`. Ore locale București. Rezervarea ocupă locul după confirmare. |
| „Ce alternativă mi s-a oferit? Aș vrea să accept.” | `reservation_status`, `answer_reservation`. `dismiss_reservation` ascunde urmărirea locală fără să anuleze rezervarea. |
| „Am scanat QR-ul. Cheamă ospătarul. A preluat cererea?” | `service_point`, `request_service`, `service_status`. Nici coșul, nici PIN-ul nu sunt necesare pentru acest apel. |
| „Particip la vizită. Adaug două cafele, apoi păstrez una. Cât e nota?” | `join_visit` cu PIN doar în pagina locală, `guest_order_state`, `add_cart_item`, `set_cart_quantity`. Cantitatea zero elimină linia proprie. |
| „Trimite doar coșul meu.” | `place_order` cu `shared=false`. Pentru coșul comun cere acord explicit. Urmărește decizia, prepararea și nota prin `guest_order_state`. |

Identitatea pentru comenzi proprii și fidelitate urmează contul conectat la asocierea vizitei. Folosește o singură sesiune pentru urmărire. Cheile anonime pentru vizite și rezervări sunt în memorie, separate pe locație și conexiune. Recomandăm aplicația web pentru urmărirea unei rezervări după închiderea conversației, inițiind rezervarea chiar din browserul pe care îl vei folosi ulterior.

## Echipă și servire

Administratorul poate opera direct. Ospătarul poate lucra cu cererile de servire înainte de începerea turei. Pentru operațiunile de vizită, rezervări, decizii, preparare și încasare, serverul verifică tura unde o cere aplicația.

| Cerere | Instrumente |
| --- | --- |
| „Arată cererile deschise, preia prima și marcheaz-o rezolvată când îți spun.” | `service_board`, `advance_service` |
| „Ce este disponibil între 19 și 21? Propune masa de lângă fereastră.” | `reservations`, `reservation_conflicts`, `save_reservation`, `propose_reservation`, `reservation_action` pentru sosire, anulare, respingere sau neprezentare. Contactele se cer separat cu `include_contact`. |
| „Deschide masa 4 pentru trei. Mai vine cineva. Repartizează masa și apoi închide vizita achitată.” | `open_visit`, `set_visit_size`, `assign_visit`, `close_visit`. PIN-ul rămâne în aplicație. |
| „Ce comenzi așteaptă? Acceptă sau refuză cu motivul indicat.” | `pending_orders`, `decide_order`. Acceptarea creează liniile de preparare, consumul și nota în tranzacția aplicației. |
| „Ce e gata la bar? Marchează produsul servit.” | `kitchen_orders`, `advance_item`. Se avansează câte o etapă. |
| „Împarte soldul în trei, trece prima parte numerar și 1 leu bacșiș.” | `visit_bill`, `record_payment` cu `amount_bani` ca sumă, `"rest"` sau `{"parts":3}`. `tip_bani` e separat. `clear_visit_cart` elimină toate liniile netrimise. |

## Gestiune, clienți și integrări

Doar administratorul locației are acces la aceste operațiuni.

| Cerere | Instrumente |
| --- | --- |
| „Ce e sub prag? Am numărat 6 litri, corectează cu motivul Inventar.” | `stock_overview`, `add_ingredient`, `count_stock`. Poți cere și istoricul mișcărilor, recepțiilor și aprovizionărilor. |
| „Alocă 125 ml de lapte per cafea și oprește vânzarea când stocul e insuficient.” | `set_recipe`, `set_auto_stock` |
| „Înregistrează o comandă internă de aprovizionare. A sosit integral.” | `create_purchase`, `resolve_purchase` pentru primire sau anulare. |
| „Verifică factura atașată și arată-mi totalul fără TVA înainte de recepție.” | [`receive_invoice`](README.md#ce-primește-recepția) |
| „Caută clientul după nume. Ce a comandat? Înregistrează punctele folosite.” | `customers`, `customer_history`, `save_customer` pentru nume, preferințe și puncte utilizate. |
| „Cum au mers ultimele șapte zile?” | `venue_insights` pentru încasări, timpi, marjă și rezultate. |
| „Importă livrarea confirmată de partener și pregătește exportul zilnic POS și PMS.” | `delivery_options`, `import_delivery` cu obiect ori fișier JSON de maximum 64 KiB, `integration_day` cu `view` egal cu `summary`, `pos` sau `pms`. Nicio trimitere externă. |

Pentru alte stări și limite consultă [fișa tehnică](../../technical-debt/12-chatgpt.md).
