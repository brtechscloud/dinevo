# Deploy Dinevo

Use a dedicated Supabase project for data and accounts, and a static HTTPS site for the browser app. Cloudflare Pages is one option. Keep staging and production separate. The repository can stay private.

## 1. Confirm the destination

Record the Git commit, Supabase project reference, Pages project, public URL and environment. Use a clean checkout and Node.js 24. Authenticate through each provider's login flow. Keep tokens out of prompts and logs.

Before changing an existing environment, identify a restorable database backup and the last working frontend deployment. Rehearse on staging with fictional data. If a target is ambiguous, stop before writing to it.

## 2. Preview the database changes

Replace `PROJECT_REF` with the confirmed reference. Use the CLI installed by the lockfile. In this version, commands without `--remote` default to the local database.

```sh
npm ci
npx supabase login
npx supabase migration list --remote=PROJECT_REF
npx supabase db push --remote=PROJECT_REF --dry-run
```

Compare the preview with [the migration files](../supabase/migrations). Resolve any unexplained differences first. Review the SQL and impact on the running app. A preview lists pending changes without validating them against live data.

After approval for this specific environment, apply the reviewed migrations and verify the resulting history.

```sh
npx supabase db push --remote=PROJECT_REF
npx supabase migration list --remote=PROJECT_REF
```

Keep the Data API limited to `public`. Preserve the access policies and the Realtime publication for `public.venue_pulses`. Configure Auth with the HTTPS site URL, [allowed redirects](https://supabase.com/docs/guides/auth/redirect-urls), verified email delivery and the intended signup policy. Review rate limits for signup and public guest actions using the [Supabase production checklist](https://supabase.com/docs/guides/deployment/going-into-prod).

## 3. Build and publish

Set these two build variables for the target in your build environment or an ignored `.env.local` file.

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | The target project's HTTPS API URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Its [publishable key](https://supabase.com/docs/guides/api/api-keys) starting with `sb_publishable_` |

[Vite exposes client variables](https://vite.dev/guide/env-and-mode) to visitors. Never supply database passwords, service keys, ANAF credentials or certificates to the frontend. Leave `VITE_MENU_ORIGIN` unset so QR links use the deployed origin. The [local SPV connector](../src/features/inventory/spv/api.ts) requires a separate server and is unavailable on static hosting.

```sh
npm run build
```

Publish **only `dist/`** to the approved Pages project using [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) or an existing build pipeline. Serve from the site root. Keep the [single-page fallback](https://developers.cloudflare.com/pages/configuration/serving-pages/) to `index.html` for direct links. A root `404.html` disables the Pages fallback.

## 4. Verify and promote

- Open `/m/miez`, `/admin` and `/servire` directly over HTTPS. Refresh each route.
- Allow Auth redirects to `/admin`, `/servire` and `/m/**` on the intended HTTPS origin. Keep the Supabase recovery template's verification link (`{{ .ConfirmationURL }}`). In staging, request “Am uitat parola” with a test account, follow the email, set a password and sign in again. Check that the same link cannot be used twice.
- In staging, create a venue, sign in, change a price and reload its public QR link. Check that the sample menu stays unchanged and the team sees live updates.
- Verify that anonymous users and a second owner cannot change that venue. Confirm that a staff account without cost access cannot retrieve costs.
- Review the [publication checklist](../SECURITY.md), confirm the production target and get approval. Repeat the preview, migration and build with production settings. Check the live URLs without writing test data to production.

If verification fails, pause the rollout. Restore the last frontend compatible with the current schema. A Pages rollback leaves the database unchanged. For a database issue, review a corrective migration or an approved recovery from backup with the data owner. Never reset a shared database.

[Supabase CLI reference](https://supabase.com/docs/reference/cli/supabase-db-push) · [Local setup](../README.md#run-locally)
