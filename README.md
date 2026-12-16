# dinevo.ro

A hospitality application for teams running restaurants, bars and accommodation across multiple locations. Guests use a QR code to order or reserve a place. Staff work from a live floor plan. Owners manage menus, teams and inventory at each location.

**[Browse the hosted menu](https://qr-menu-community.able-coot-3003.chatgpt.site/m/miez)** · [Run locally](#run-locally) · [Architecture](ARCHITECTURE.md) · [Operator guide in Romanian](docs/operations.md)

The hosted Miez menu shows an earlier release. The workflows below are available in the local application. The interface is in Romanian.

![Staff view of a restaurant with five tables, occupancy, a terrace and a garden](docs/images/plan.jpg)

## From a QR scan to a kitchen ticket

A guest can call a waiter without starting an order. To order, they join the current visit with a PIN, pick options and review their own items or the shared cart. Sending a request leaves the bill unchanged. Staff can accept it or decline with a reason.

| Choose a table | Await staff approval | Accepted and billed |
| --- | --- | --- |
| ![Guest selects table 5 on the restaurant plan](docs/images/booking.jpg) | ![A 16 lei cappuccino is pending and the bill is zero](docs/images/request.jpg) | ![The accepted cappuccino is queued and the bill is 16 lei](docs/images/accepted.jpg) |

The two order screenshots show the same request. Acceptance creates the kitchen tickets, records ingredient use and adds the items to the bill in one PostgreSQL transaction. If the kitchen and bar cannot cover the combined recipe requirements with usable stock, PostgreSQL rolls back the entire order. [Review the order transition](supabase/migrations/20261215194000_confirmation.sql) and [the FEFO inventory trigger](supabase/migrations/20261216130000_fefo.sql).

## What each role can do

| User | Workflow |
| --- | --- |
| Owner | Set up locations and legal entities, manage fiscal and SPV access, configure venue roles and review authorized operations. |
| Administrator, manager, stock keeper, chef, bartender, waiter, receptionist | Work in the selected venue with role defaults and optional individual permissions. Delegated team managers can grant only permissions they hold, within their role limits. |
| Guest | Browse without an account, choose an available table, bar seat or room on a plan or list, review an alternative, order and track the bill. |
| Signed-in customer | Associate a visit with an account for order history and loyalty credit. |

## Multi-location operations

The [operator guide](docs/operations.md#gestiune-pentru-mai-multe-locații) covers five connected workflows. The [acceptance checklist](docs/gestiune-multilocatie.md) records the observed balances and remaining limits.

1. **Receiving** — Review the invoice allocation, confirm actual quantities and print the prefilled receipt. Record missing, damaged or refused goods, close the remainder, move undelivered quantities within the company or return goods against the original receipt. A supplier credit note is recorded separately from a physical return, either manually or from a [UBL example](docs/examples/credit-note.xml). [Receipt documents](supabase/migrations/20261216010100_receipt_documents.sql) · [Receiving actions](supabase/migrations/20261216010200_receiving_actions.sql)
2. **Stock transfers** — Move goods between kitchen, bar and an optional central store. Dispatch removes source stock, receipt adds destination stock, and rejection or reversal records the outcome. [Stores](supabase/migrations/20261216020000_stock_stores.sql) · [Transfers](supabase/migrations/20261216020100_stock_transfers.sql)
3. **Roles and permissions** — Assign roles per venue, customize individual access and keep cost visibility separate from financial visibility. [Roles](supabase/migrations/20261216000000_roles.sql) · [Enforcement](supabase/migrations/20261216000001_role_enforcement.sql)
4. **Procurement** — Maintain suppliers, compare unit prices, review suggested quantities and approve a purchase order. Print it or open a prepared email for explicit sending. Link the invoice before receiving. [Procurement](supabase/migrations/20261216030000_procurement.sql)
5. **Operations overview** — Compare authorized locations over the same period, inspect current stock and transit, record losses and review known costs and margins. [Losses](supabase/migrations/20261216040000_stock_losses.sql) · [Overview](supabase/migrations/20261216040100_operations_overview.sql)

<details>
<summary>Location directory and invoice review</summary>

Each location has its own menu, staff link, floor plan, bookings and inventory. The owner can open one team directly into order review and another on the floor plan.

![Two locations with independent staff landing pages](docs/images/locations.jpg)

The [sample CSV](docs/examples/reception.csv) contains five litres of milk and two kilograms of coffee. A [minimal UBL example](docs/examples/reception.xml) shows the equivalent fields for quantities in millilitres and grams. The operator checks ingredient matches, quantities and net prices before posting the receipt.

![Invoice review with a net value of 212.50 lei](docs/images/receipt.jpg)

</details>

<a id="pornire-locală"></a>
### Following a lot through service

In **Gestiune → Loturi**, a stock keeper can trace a supplier receipt through transfers, consumption, returns, losses and physical counts. The [lot ledger](supabase/migrations/20261216100000_lots.sql) keeps the same lot identity across locations, even when each venue has a different ingredient ID. Quantities in transit stay out of service until the receiving store confirms delivery.

The FEFO allocator uses the earliest expiry first. It skips expired lots and central storage, then falls back to undated stock. Each order item records the cost of the quantities actually consumed. A [physical count](supabase/migrations/20261216140000_lot_counts.sql) checks each selected balance revision before committing. A dispatch followed by a rejection invalidates the count even if the quantity is back where it started.

[Operator walkthrough](docs/operations.md#loturi-expirări-și-inventar-fizic) · [Local verification and limits](docs/trasabilitate-loturi.md)

## Run locally

Use Node.js 24, npm and Docker with Linux containers. Start Docker and run these commands from the repository root.

```sh
npm ci
npm run local
```

[The launcher](scripts/start-local.mjs) starts Supabase, applies pending migrations and supplies Vite with the local API URL and publishable key. The first run downloads container images. Local development needs no hosted account or `.env` file.

1. Open [Miez](http://127.0.0.1:5178/m/miez) to browse the read-only sample. In [Administration](http://127.0.0.1:5178/admin), create a demo owner with a fictional venue name, an email address and a password of at least 10 characters. The first location starts with a copy of Miez. Additional locations start empty.
2. Select **Meniu → Vezi meniul** and open the location's URL in a private window. Change the cappuccino price in the editor and reload that same URL. The QR stays valid.
3. In **Plan**, add a table and open a visit. Open the table's QR link as the guest and choose **Comandă produsul**. Enter the visit PIN, add a product, then choose **Verifică comanda → Confirmă și trimite**.
4. In the [staff workspace](http://127.0.0.1:5178/servire), select the location and choose **Comenzi de confirmat → Acceptă comanda**. Check **Bucătărie și bar** and the guest's bill.

Use fictional data on a trusted network. Local email confirmation is off. Docker may expose API and database ports `45321` and `45322` beyond loopback. Stop Vite with Ctrl+C, then use `npm run stop` to stop the containers while retaining local data.

<a id="încearcă-meniul-în-două-ferestre"></a>
<a id="două-file-editează-același-meniu"></a>
### Receive one invoice across two locations

An organization can run several legal entities. Link two locations to one company in **Locații → Firme** using the fictional buyer ID `12345678`. In **Gestiune → Facturi**, import the [sample supplier invoice](docs/examples/spv-invoice.xml) and split the two litres of milk between the locations. Confirm only what each one receives. The outstanding quantity stays on the invoice and each stock ledger records its own intake.

[Allocation](supabase/migrations/20261215205000_company_bills.sql) validates the buyer, destinations and line totals. [Receipt](supabase/migrations/20261216110000_lot_receipts.sql) locks the delivery, checks prior receipts and posts the stock movements atomically. Duplicate invoice numbers from the same supplier are rejected within the company.

More walkthroughs cover [concurrent edits](docs/operations.md#două-file-editează-același-meniu), [phone preview](docs/operations.md#telefon-în-rețeaua-locală), [visual reservations](docs/operations.md#plan-și-rezervări) and [invoice imports](docs/operations.md#gestiune-și-facturi).

## Architecture and decisions

**React 19 · TypeScript · Vite · Supabase Auth · PostgREST · PostgreSQL 17 · Realtime**

The [application shell](src/app) composes [feature modules](src/features). Each module owns its UI, data calls and domain logic. The shared layer contains [UI primitives](src/shared/ui), [design tokens](src/styles/tokens.css) and the [generated API contract](src/shared/api/database.types.ts).

| Decision | Consequence |
| --- | --- |
| [Keep the original venue identifier](supabase/migrations/20261215190000_locations.sql) | Existing QR links survive name changes and the move to multiple locations. A location contains spaces, each with its own levels and bookable places. |
| [Enforce permissions in PostgreSQL](ARCHITECTURE.md#organizație-locații-și-acces) | Auth supplies identity. Grants, row-level policies and RPC checks enforce ownership, membership and active shifts. Public menu URLs are discoverable. Internal staff, inventory and guest contact data stay behind authorized operations. |
| [Separate geometry from reservations](supabase/migrations/20261215200000_visual_reservations.sql) | Moving a table changes the plan while its QR and history stay intact. A place stays available until a booking is confirmed. The database checks availability again on confirmation. |
| [Use revisions for edits](src/features/catalog/api.ts) and request IDs for retries | An outdated catalog edit requires review, even if a different product changed. Retrying an identical order or receipt after a lost response avoids duplicate charges or stock. |
| [Encode photos on-device](src/features/media/encode.ts) | JPEG thumbnails and display copies are stored with their owner in PostgreSQL. This keeps local setup small and writes atomic, at the cost of database growth as galleries expand. |

## Development and scope

| Command | Result |
| --- | --- |
| `npm run build` | Type-check the project and build the frontend into `dist/`. |
| `npm run db:types` | Regenerate TypeScript types from the running local database after a migration. |
| `npm run db:types:check` | Compare the committed API contract with the local schema without rewriting files. |

For a separate Supabase project, see [configuration and hosting](docs/operations.md#configurare-pentru-un-proiect-supabase-separat). The local preview includes a guest-only LAN mode. Its URLs are temporary.

Payments are recorded manually. POS and PMS integrations export data, and deliveries can be imported. Live payment processing, provider sync and production email require external services. Invoice intake accepts CSV, UBL XML and RO e-Factura ZIP archives in RON. The [local SPV connector](docs/operations.md#conectarea-la-spv) requires ANAF credentials and has not been verified against a live account. Scans, automatic credit-note retrieval and signature verification are outside its scope. Credit notes can be entered manually or loaded as UBL 381 XML or ZIP for review. See the [local walkthroughs](docs/operations.md) for verification steps. [Engineering backlog](technical-debt/README.md) · [Product scope](ROADMAP.md) · [Design](DESIGN.md)

## Code provenance

The [original public revision](https://github.com/brtechscloud/qr-menu/tree/16ebae7f8267516426f8e0ea8e63ea2d5dbf02eb) is covered by its [upstream MIT license](LICENSE.upstream).
