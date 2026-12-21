# Contributing to Rádio Gympel

Start with the [local walkthrough](README.md#run-locally). You can test both sides of a request without a Cloudflare account. Use invented songs and messages when sharing a reproduction.

## Where to start

- **Student form and status:** `app/page.tsx`, `app/picker.tsx`, `app/challenge.tsx`.
- **Presenter controls and QR codes:** `app/studio/`. Shared display components live in `app/ui.tsx`.
- **API and music search:** `worker/index.ts`, `worker/search.ts`, `lib/music.ts` and `lib/search.ts`.
- **Queue and privacy:** `lib/store.ts`, `lib/queue.ts`, `lib/submission.ts` and `lib/security.ts`. Keep dedications and recipients out of public and receipt responses.
- **Deployment:** `scripts/`, `wrangler.jsonc` and `migrations/`. Add a new numbered migration rather than editing one that has already run.

Write issues, pull requests, code comments and documentation in English. Keep student and presenter text, including API errors displayed in the app, in Slovak. The dated files in `docs/superpowers/` record past decisions; follow the [deployment guide](docs/deployment.md) for current setup.

## Work locally

Use Bun for dependencies and scripts. Commit `bun.lock` when dependencies change. `bun run dev` and `bun run start` are aliases for `bun run cf:dev`. Wrangler watches Worker changes. Restart the command after changing pages, CSS or migrations so it rebuilds the static export and applies local migrations. To apply migrations alone, run `bun run db:migrate:local`.

| Command | What it checks |
| --- | --- |
| `bun run test` | Node.js tests, including local D1 and access control |
| `bun run typecheck` | Next.js route types and TypeScript |
| `bun run cf:check` | Tests, types, static export and Wrangler dry run |
| `bun run test:browser` | Mobile requests, studio login, moderation, QR downloads and privacy using a temporary local database |

The browser test requires Google Chrome, internet access and port `3100` available. Run it for changes to the request or studio flow. Use `bun run cf:check` before submitting a change.

## Send a change

1. For a bug, describe how to reproduce it. For a larger feature, open an issue first and explain who would use it during a show. [Report vulnerabilities privately](SECURITY.md).
2. Create a topic branch from `develop`. Keep changes focused and add regression coverage for behavior changes.
3. Use an English Conventional Commit subject, such as `fix(studio): preserve the queue after a retry`.
4. Open a pull request against `develop`. Include the problem, how you tested the fix and, for UI changes, a screenshot with fictional data. Omit deployment credentials, database IDs, receipts and real student information.

By submitting a contribution, you agree to license it under the project's [EUPL-1.2](LICENSE).
