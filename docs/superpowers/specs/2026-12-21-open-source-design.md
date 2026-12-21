# Preparing Rádio Gympel for open source

Make the repository useful to a school or contributor outside GKŠM. A reader should understand what the project does, try both roles locally without a Cloudflare account, and deploy to their own infrastructure.

## Approaches

An English-only product would change the experience for students. A bilingual product would introduce a second locale to maintain. The chosen approach is English for contributors and Slovak for students and presenters. Keep the name, UI, API messages shown in the UI, and matching test assertions in Slovak.

## Scope

- Write an English README with a quick start and links to setup, deployment, contribution and security reporting instructions. Translate development notes, script diagnostics and configuration guidance. Provide GitHub issue and pull request templates.
- Include the English EUPL-1.2 text and package metadata. Credit third-party assets separately, particularly the school logo. Do not imply permission to reuse school branding.
- Make the checked-in D1 setup generic and document how to supply an installation's own database ID, including the upgrade step for the current maintainer. Check for accidentally tracked credentials and verify the local and dry-run workflows.
- Set an English GitHub description and relevant topics. Leave publication and production deployment to the maintainer.

Proposed GitHub description: **A school radio request app built for GKŠM in Modra, Slovakia. Students request songs and send dedications; presenters moderate a live queue on Cloudflare Workers and D1.**
