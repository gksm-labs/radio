# Cloudflare Worker + D1 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution.

**Goal:** Deliver local development, offline deployment checks and a single production deployment command.

**Architecture:** Export the existing Next pages as Workers Static Assets. A native Worker implements the four API routes against a single D1 binding.

**Tech Stack:** Node 24, Wrangler, D1, Next.js static export.

**Spec:** [Cloudflare](../specs/2026-12-17-cloudflare-design.md)

## Global Constraints
No remote deployment, no local data upload. Keep password auth, Turnstile, links and manual submission. No Git repository.

## Review Focus
- Simultaneous studio changes never both succeed with the same version (1).
- Closed intake cannot lose an earlier retry or accept new data (1).
- Private receipt, secret and dedication data stay out of public responses (1–2).
- Production fails closed on missing keys or development settings (2–3).
- Local and remote migrations are explicitly separate (3).

### Task 1: D1
- [x] Adapt `tests/{air,store}.test.ts` to real local D1 and asynchronous operations. Test conflicting writes and retries against a closed station. Watch the pre-migration failure.
- [x] Add `migrations/`, `lib/store.ts`: batched insert and read, consistent snapshots, version-guarded moderation. `npm test` for queue and timing coverage.

### Task 2: Worker and static pages
- [x] Exercise password, cookie, host and Turnstile failure paths in `tests/{security,access}.test.ts`.
- [x] Replace Next route handlers with `worker/` handlers, port `lib/security.ts` and `lib/search.ts`, export static pages via `next.config.ts`. Reduce background polling. Verify tests and types.

### Task 3: Wrangler workflow
- [x] Add `wrangler.jsonc`, `scripts/`, `package.json` and documentation for dev, dry-run, D1 creation and guarded deploy. Verify missing config cannot deploy.
- [x] Run `npm run cf:check` and `npm run test:browser` with an isolated local Wrangler database. Review deployment safety, bundle size and local search results.
