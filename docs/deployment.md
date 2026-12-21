# Deploy Rádio Gympel to Cloudflare

One Worker serves the static site and API. It needs a D1 database, a Turnstile widget and a studio password. [Try the local version first](../README.md#run-locally) to check the request flow.

## 1. Choose the account and database

Run these commands from the repository root with Node.js 24 and Bun installed:

```sh
bun install --frozen-lockfile
bun run cf:login
```

If you belong to multiple Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` to the intended account. For a first deployment to `workers.dev`, choose an account subdomain in **Workers & Pages**.

**Existing installation:** The repository now ships an all-zero `database_id`. Before your next deployment, look up your **existing** database in Cloudflare's D1 dashboard or run `bunx wrangler d1 list`. Copy its name and UUID into the `DB` binding below. Skip database creation. Reusing the same database keeps the queue and history.

**New installation:** Run this once to create `radio-gympel` in Western Europe:

```sh
bun run db:create
```

In [wrangler.jsonc](../wrangler.jsonc), find the `d1_databases` entry with `binding` set to `DB`. Set `database_name` to the database name and replace the zero `database_id` with its UUID. Keep the file valid JSON without comments: the deployment script parses it directly. Keep these installation-specific changes out of upstream pull requests.

The top-level `name` is the Worker name. Change it before deploying if another Worker in your account already uses `radio-gympel`.

## 2. Configure Turnstile and the studio

Create a **Managed** widget in [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile). Allow your Worker hostname, for example `radio-gympel.<your-subdomain>.workers.dev`, plus any custom hostname. Enter hostnames without a scheme or path.

Keep your existing `.env.deploy` when upgrading. To create it only if missing, run:

```sh
test -e .env.deploy || cp .env.example .env.deploy
```

Fill in the ignored `.env.deploy` file. Environment variables take precedence over the file.

| Variable | Value | Used by |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Unique shared studio password, at least 12 characters | Worker secret |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Public site key for the widget | Browser, embedded at build time |
| `TURNSTILE_SECRET_KEY` | Secret key for the same widget | Worker secret |

For CI, supply these variables only in a trusted deployment job, along with `CLOUDFLARE_ACCOUNT_ID` and a `CLOUDFLARE_API_TOKEN` with Workers Scripts and D1 edit permissions. Set the intended database ID in the deployment checkout before running the script. Never expose deployment credentials to pull request jobs.

The deployment script passes the public site key to the build and forwards Cloudflare credentials only to remote migration and publication commands. Tests, type checks, the static build and the dry run inherit a limited set of environment variables. Keep secrets out of `.env`, `.env.local` and other files that build tools can load independently.

## 3. Check and deploy

`bun run cf:check` runs tests, type checks, a static build and a Wrangler dry run without changing your Cloudflare account. It uses a test site key and does **not** validate production settings. Do not publish `out/` from a local check or development session.

When ready to apply remote migrations and publish, run:

```sh
bun run deploy
```

The script validates the database ID and credentials, runs the checks with a production build, applies pending remote D1 migrations and publishes the Worker and assets. It passes the password and Turnstile secret to Wrangler through a temporary secrets file. If publishing fails after migration, the migrations remain applied. Fix the error and rerun the same command.

Local development uses `.wrangler/state/` separately. Deployment does not upload local requests or import a legacy `data/radio.sqlite` file.

## 4. Check the station

For a custom domain, use **Workers & Pages → your Worker → Settings → Domains & Routes → Add → Custom Domain**. Allow the hostname in Turnstile, then open `/studio` on that domain so the QR code points there.

Scan the code with a phone. Submit a sample request, approve it and mark it as playing. Confirm that the public list shows the track without the dedication. If verification fails, check the exact hostname and that both keys belong to the same widget.

## Security and operations

- **Studio sessions.** Migration `0002_studio_sessions.sql` adds a session table. Presenters must sign in again after the first upgrade. The signed HttpOnly cookie still lasts 12 hours. Signing out removes the session from D1; **Odhlásiť všetky zariadenia** revokes all current sessions, including your own. If someone knows the password, rotate it and redeploy. Expired session records are cleaned up on login.
- **Request data.** There is no automatic expiration of songs or dedications. The 500-request limit applies only to active requests. Existing records are preserved during upgrades; a station over capacity can still moderate the queue. Hiding a dedication does not erase it. Restrict studio access to trusted presenters.
- **Rate limits.** `wrangler.jsonc` defines login, search, submission and read limits per Cloudflare location. The public feed, private status and studio each have their own budget of 3,000 reads per minute per IP to accommodate shared school networks. Tune this using observed traffic and D1 usage.
- **Browser security.** Use the Bun scripts to build. Each build adds hashes of the exported Next.js scripts to `out/_headers`. Keep this file and the HTML from the same build. Avoid transformations that rewrite inline scripts after the build. If you change music providers or Turnstile settings, verify the content security policy in `public/_headers` and rerun `bun run test:browser`.
- **HTTPS and HSTS.** For a custom domain, verify the certificate, HTTPS redirects and renewal on every affected hostname. Then enable HTTP Strict Transport Security in Cloudflare's **SSL/TLS → Edge Certificates** settings for the intended scope. Start with a short `max-age`; leave subdomains and preloading disabled unless the whole domain is ready for HTTPS. Verify the response header on the production HTTPS site.
