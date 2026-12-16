# Security and source publication

## Report a security concern

Use a private channel with the maintainer. If GitHub shows **Security → Report a vulnerability**, use that form. Include the affected commit, the role involved and what happened using fictional data. Keep credentials, invoices and guest details out of public issues.

## Quick review with Codex or Claude Code

```text
Review this checkout for public release using SECURITY.md. Work read-only.
Check reachable Git history, tracked files, dependencies and GitHub metadata.
Report blockers with file paths, never secret values. List anything unchecked.
Do not upload files, change visibility, push, rewrite history or deploy.
```

## Before making a repository public

Review the exact revision and every branch or tag that will become visible. Run these checks in a clean, full checkout with [Gitleaks](https://github.com/gitleaks/gitleaks) v8.30 or later on your PATH, before installing dependencies. Check that the scanner reports a nonzero amount of data.

```sh
git status --short --branch
git rev-parse --is-shallow-repository
git branch --all
git tag --list
gitleaks git --redact --ignore-gitleaks-allow --log-opts="--all --full-history -m" .
gitleaks dir --redact --ignore-gitleaks-allow .
npm audit
```

A shallow clone or missing refs leave history unchecked. `npm audit` checks dependencies with the configured npm registry. A clean scan covers only what those tools recognize.

- Review author emails, old commits, deleted files and any scanner exclusions. Check local settings, database exports, tokens, private keys and certificates. Store signing credentials outside the checkout.
- Review screenshots, PDFs, QR destinations, invoice samples, brand assets and planning notes for private information and redistribution rights.
- Review GitHub issues, pull requests, releases, packages, Actions logs and artifacts. Check [what changes with repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
- Keep the [MIT license for all code](LICENSE), [original attribution](LICENSE.upstream) and [font licenses](brand/fonts). Review the [separate rights in brand artwork](BRAND.md) before distributing a fork.
- If a credential was committed, revoke or rotate it first. Coordinate any [history cleanup](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository), then repeat the review.

## Running safely

Use fictional data locally. Run `npm run local` with Docker Engine 28+ and a local Docker context. The [launcher](scripts/loopback/start.mjs) sets explicit IPv4 loopback bindings and checks the published ports. Running `supabase start` directly bypasses this protection. See [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/).

```sh
docker port supabase_kong_qr-menu
docker port supabase_db_qr-menu
docker port supabase_inbucket_qr-menu
```

Expect only `127.0.0.1:45321` for the API, `127.0.0.1:45322` for PostgreSQL and `127.0.0.1:45324` for the local Mailpit inbox. SMTP and POP3 are not published to the host. The inbox contains password-reset links. Keep it on loopback and use fictional accounts. If you see other addresses, run `npm run stop` and check the [local setup](docs/operations.md#pornire-locală). The optional [phone preview](docs/operations.md#telefon-în-rețeaua-locală) serves guest actions on port `5179`. Enable it only on a trusted network.

For a hosted environment, follow the [deployment guide](docs/deployment.md). Treat menu URLs and browser configuration as public. Keep server secrets separate from the build. Publishing source, deploying a site and changing DNS each require their own decision.
