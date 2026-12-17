# Rádio Gympel • Access & advent Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution.

**Goal:** Replace password access with Cloudflare Access and make the student page feel like Christmas at GKŠM.

**Architecture:** Protect a single path tree, `/studio` including `/studio/api`. Verify the Access application JWT at both server boundaries, never on the client. Keep the student form public.

**Tech Stack:** Next.js, `jose`, SVG and CSS.

**Spec:** [Radio](../specs/2026-12-16-radio-design.md) with the user's follow-up replacing the password and hero. Google policy is configured by the operator.

## Global Constraints
No production or development password fallback. No date. Keep the search, manual entry and Turnstile behavior.

## Review Focus
Reject missing configuration, wrong audience, expired tokens and invalid signatures. Respect reduced motion.

### Access
- [x] `tests/access.test.ts` and `tests/browser.mjs`: signed JWT accepted, wrong claims denied, unauthenticated GET/POST rejected, old password endpoint removed. Verify red via `npm test`.
- [x] `lib/access.ts`, `app/studio/`: validate using issuer and audience on page and route, remove local sessions from `lib/security.ts`, update `.env.example` and `README.md`. Verify with signed test tokens.

### Winter hero
- [x] `app/page.tsx`, `app/style.css`, `public/*.svg`: retain the navy #091B45, blue #244AD7, snow #F4F8FF, gold #FFBA00, add holly red #EE4051. Space Grotesk with a left-aligned two-line heading. Replace generic holiday decoration with a snowy silhouette of the actual school.

```
desktop: [school] [Vianoce      | hat on radio] [fir trees]
                  [na gympli    |             ]
                  [dedication invitation      ]
                  [song search                ]
mobile:           [heading | radio]
                  [invitation     ]
                  [song search    ]
```

- [x] `npm test`, `npm run test:browser`, `npm run build`, inspect screenshots at 375px and 1366px.

## Revision (user request)
- [x] Cloudflare Access removed at the user's request; `/studio` is protected by `ADMIN_PASSWORD` with a signed 12-hour HttpOnly cookie scoped to `/studio`. `jose`, `lib/access.ts` and the JWT fixtures were deleted. Verified: `tests/access.test.ts` RED→GREEN, 13/13 unit tests, Chrome flow (wrong password, login, moderation, logout), typecheck, build.
