# dinevo.ro

Dinevo connects reservations, QR orders and inventory across restaurants, bars and hotels. Staff can follow a table from booking to payment. Owners can trace the milk in a cappuccino back to the supplier.

[Guest demo](https://dinevo.brtechs.ro/m/miez) · [Owner](https://dinevo.brtechs.ro/admin) · [Staff](https://dinevo.brtechs.ro/servire) · [Run locally](#run-locally) · [Use Codex or Claude Code](#use-codex-or-claude-code) · [Deploy](docs/deployment.md)

The app is in Romanian. Explore the fictional Miez café without signing in. Use sample data on the hosted demo.

## A cappuccino at table 2

<p>
  <img src="docs/images/plan.jpg" width="55%" alt="Staff floor plan with three guests at table 2">
  <img src="docs/images/request.jpg" width="20.6%" alt="The guest requests a cappuccino for 16 lei. The bill is still zero.">
  <img src="docs/images/accepted.jpg" width="20.6%" alt="Staff accept the same request and the bill becomes 16 lei.">
</p>

A guest orders a **16 lei** cappuccino. The bill stays at **0** until staff accept. The kitchen ticket, bill and stock then update together. If another order used the last available milk, the guest owes nothing and the kitchen gets no ticket.

<a id="pornire-locală"></a>

## Run locally

Start Docker Engine 28+ with Linux containers. Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run local
```

[Sample menu](http://127.0.0.1:5178/m/miez) · [Owner](http://127.0.0.1:5178/admin) · [Staff](http://127.0.0.1:5178/servire)

The [launcher](scripts/start-local.mjs) starts Supabase and updates the local database. No cloud account or `.env` needed. Stop with Ctrl+C and `npm run stop`. Data persists.

<a id="încearcă-meniul-în-două-ferestre"></a>
<a id="două-file-editează-același-meniu"></a>

**Try it.** Create a venue under **Owner**. Open **Meniu → Vezi meniul** in a private window. Edit the cappuccino price under **Owner** and reload the guest window. Same QR, new price. [Try concurrent edits](docs/operations.md#două-file-editează-același-meniu).

The [local setup](docs/operations.md#pornire-locală) binds the API and PostgreSQL to `127.0.0.1`. Use fictional data. Signup confirmation is off locally. [Password reset](docs/operations.md#resetarea-parolei) emails go to [Mailpit](http://127.0.0.1:45324).

## Use Codex or Claude Code

**Local**

```text
Run Dinevo locally using README.md. Reuse it if already running.
Preserve data, keep secrets private and skip deployment.
Verify /m/miez and /admin, then give me both URLs.
```

**Cloud**

```text
Deploy Dinevo to Supabase and Cloudflare Pages using docs/deployment.md.
Show targets, pending migrations and rollback steps. Keep secrets private.
Get approval before staging changes and again before production.
Publish only dist/ and verify the URLs. Leave DNS and repo visibility unchanged.
```

## Where to start in the code

| What happens if… | Where to look |
| --- | --- |
| Staff accept the same order twice? | [Order approval](supabase/migrations/20261215194000_confirmation.sql) keeps one ticket and one charge. |
| Milk is on its way to the bar? | [Stock selection](supabase/migrations/20261216130000_fefo.sql) skips goods in transit and uses the batch closest to expiry first. |
| Stock moves during a count? | [Physical counts](supabase/migrations/20261216140000_lot_counts.sql) flag changes to the lots being counted before saving. |

**React · TypeScript · Vite · Supabase · PostgreSQL**

[Architecture](ARCHITECTURE.md) · [Operator guide](docs/operations.md) · [Verified inventory workflows](docs/trasabilitate-loturi.md) · [Security and publication](SECURITY.md)

Payments are recorded manually. The [e-invoicing connector](docs/operations.md#conectarea-la-spv) is local only and unverified against live ANAF accounts.

## License

All project code is [MIT licensed](LICENSE). The Dinevo name, logos and brand artwork remain with brtechscloud. See [brand use and third-party credits](BRAND.md) and the [original MIT notice](LICENSE.upstream).
