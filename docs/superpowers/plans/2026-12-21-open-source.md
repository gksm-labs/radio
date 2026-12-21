# Open Source Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give schools an English entry point to run and contribute to Rádio Gympel.

**Architecture:** Keep the Slovak app and Worker API intact. Use the existing Wrangler configuration guard for new installations and GitHub's native community files for contributions.

**Tech Stack:** Bun, Node.js 24, Next.js static export, Cloudflare Workers and D1, GitHub CLI.

**Spec:** [Open source design](../specs/2026-12-21-open-source-design.md)

## Global Constraints

English for contributors; Slovak for students and presenters. EUPL-1.2 for project code. Keep the repository private and use local checks only for deployment.

## Review Focus

- A fresh checkout must work without Cloudflare credentials.
- A placeholder D1 ID must stop production deployment.
- An existing installation needs instructions for reusing its database.
- The README and package metadata should identify the same code license.
- Public issue reports should omit private student and deployment data.

### Task 1: Portable setup

- [x] Inspect tracked files and Git history for credentials, reporting paths only. Check `tests/deploy.test.ts` covers zero IDs.
- [x] Use the all-zero UUID in `wrangler.jsonc`; translate `.env.example`, `scripts/config.mjs` and `scripts/cloudflare.mjs` diagnostics without changing `productionConfig(id, values)`.
- [x] Run `bun run test` and `bun run cf:check`; expect tests, types, export and dry run to pass without production credentials. Commit the setup changes.

### Task 2: Contributor experience

- [x] Add `LICENSE` from SPDX EUPL-1.2, `package.json` metadata and a license link in `README.md`. Compare the license against its source.
- [x] Write `README.md`, `docs/deployment.md`, `CONTRIBUTING.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/{bug_report,feature_request}.md` and `.github/pull_request_template.md`. Cover existing D1 reuse and private reporting.
- [x] Translate remaining Slovak prose in `docs/superpowers/`. Check relative links, commands, privacy guidance and `git diff --check`. Commit the documentation.

### Task 3: GitHub

- [x] Apply the approved description and relevant topics via `gh repo edit gksm-labs/radio`. Verify description, topics and private visibility via `gh repo view`.
