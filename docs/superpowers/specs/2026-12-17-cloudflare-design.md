# Rádio Gympel on Cloudflare

Use Cloudflare as the primary platform. Preserve `/`, `/studio`, their features and the privacy of dedications. Next.js exports static assets, the Worker serves the existing API and D1 stores requests, state and timestamps. Use Wrangler with a separate local D1 for development. Production starts with an empty database; leave `data/radio.sqlite` untouched.

## Approaches

- **One native Worker with D1 (chosen):** Share logic between local and production environments and serve the pages without a running Next.js server. Replace synchronous SQLite transactions.
- Maintaining both a Node.js server and a Worker would preserve the original startup workflow at the cost of a second implementation and test path.

## Deployment

Use `bun run cf:dev` locally, `bun run cf:check` to verify without publishing and `bun run deploy` to migrate and publish after setting up D1 and Turnstile. Keep the studio password and secret key on the server. Local test values must not unlock a public Worker. The migration work itself must not publish or write to the Cloudflare account.
