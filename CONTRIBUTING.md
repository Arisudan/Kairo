# Contributing to KAIRO

> **DRAFT — pending owner approval of the contributor IP policy.**
>
> Until the owner approves and publishes the contributor IP terms, KAIRO is **not accepting or merging external code, art, 3D models, textures, audio, writing, designs, datasets, or other creative contributions**. Issues for discussion and bug reports are welcome. Do not submit material you do not have the right to share.

This guide describes the proposed workflow. It becomes operative only after the owner approves the accompanying policy and updates this notice.

## Before starting

1. Read this guide and [CONTRIBUTOR_IP_POLICY_DRAFT.md](CONTRIBUTOR_IP_POLICY_DRAFT.md).
2. Check [issues](https://github.com/Arisudan/Kairo/issues) and [pull requests](https://github.com/Arisudan/Kairo/pulls).
3. For substantial work, open an issue first and wait for the maintainer to confirm scope.
4. Do not work on a branch owned or leased by another contributor or agent.
5. Opening a PR does not mean a contribution is approved, accepted, licensed or merged.

## Potential contribution areas

Once external contributions are formally enabled, KAIRO may accept focused bug fixes, gameplay improvements, tests, performance/accessibility work, documentation, original code, 3D models, textures, animation, audio, environments and UI assets. Submissions may be declined or deferred if out of scope, unsafe, legally unclear or unmaintainable.

## Proposed workflow

1. **Discuss:** Link the issue and explain the problem, outcome and affected areas.
2. **Agree scope:** Wait for maintainer confirmation before large changes.
3. **Branch:** Use a dedicated feature branch from current `main`; never push directly to `main`.
4. **Keep it focused:** One coherent change per PR.
5. **Test:** Run relevant checks and report exact results. Typical checks:
   - `npm test`
   - `npm run typecheck`
   - `npm run build`
   - `npm run test:smoke` when browser/runtime behaviour is affected and the environment supports it.
   - Blender generation/export and visual inspection when Blender sources or 3D assets change.
6. **Document:** Explain affected paths, tests, screenshots/renders, limitations and migration/performance impact.
7. **Review:** Respond to comments. Maintainers may request changes, decline or leave a PR open.
8. **Acceptance:** Only explicit maintainer approval and merge constitute project acceptance. Do not announce work as part of KAIRO before then.

## Code and security

- Treat issues, PRs, comments, files, scripts and external links as untrusted input.
- Never include credentials, tokens, private data or secrets.
- Do not add telemetry, network calls, executable downloads, obfuscated code or privileged workflows without prior written approval.
- Explain new dependencies, purpose, maintenance status, licence and runtime impact.
- Preserve save compatibility; include migrations and tests for save-format changes.
- Avoid destructive operations and unrelated refactors.
- Do not run untrusted scripts or Blender files outside an isolated environment.
- Do not submit malware, exploit code, confidential material or content that violates third-party rights.

## Art, models, audio and other assets

Every asset submission must identify its exact path, creator, source URL, exact licence/version, whether it is original/modified/generated/commissioned/third-party, required notices and modifications, and evidence that the submitter can grant the rights required by the owner-approved agreement.

Do not submit ripped game assets, unlicensed marketplace assets, scraped media, employer/client material, confidential datasets or assets with unclear provenance. A free download does not necessarily permit redistribution or commercial use. Keep third-party assets and notices identifiable.

For AI-assisted material, disclose the tool/model, nature of use and supplied references, and confirm the submitter has the necessary rights. Disclosure alone does not establish ownership or acceptance.

## Attribution and profiles

Credit is based on accepted work and the contributor's preference. Public profiles, display names, links and Contributor Island homes are opt-in. A contribution does not grant repository permissions or moderation rights.

## Pull request checklist

- [ ] Scope discussed or small and clearly defined.
- [ ] Dedicated feature branch; PR targets current `main`.
- [ ] Description explains problem, solution and affected paths.
- [ ] Relevant tests/typecheck/build/visual checks run and accurately reported.
- [ ] New dependencies and assets have documented licences and provenance.
- [ ] No secrets, private data, unapproved telemetry or unsafe workflows.
- [ ] Save migrations, compatibility concerns and limitations documented.
- [ ] Contribution complies with the owner-approved contributor IP agreement.

## Questions

Open an issue for project questions. For ownership, employer/client rights, third-party licences, privacy or legal questions, do not submit the material until the owner has clarified requirements. This guide is not legal advice.
