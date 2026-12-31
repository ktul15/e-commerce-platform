# Repository Guidelines

## Project Scope and Current State

This repository currently contains `01-ecommerce-platform-spec.md`, the implementation contract for a single-retailer storefront and admin dashboard. Read it before coding and follow its implementation sequence. The application has not been scaffolded. Keep work within the specified MVP; document blockers and ask before expanding scope or changing the database choice.

## Project Structure & Module Organization

Use `client/` for React + TypeScript, Vite, Tailwind CSS, React Router, and TanStack Query. Use `server/` for Express + TypeScript and a REST API under `/api`. Store PostgreSQL schema, checked-in Prisma migrations, and deterministic seeds under `server/prisma/`. Organize backend code by feature, with routes, handlers/services, and data access only where useful. Keep reusable UI components and local or reliably seeded media in the client. Avoid empty abstraction layers.

## Build, Test, and Development Commands

No `package.json` or executable project commands exist yet. During scaffolding, provide a simple npm workflow with scripts such as:

- `npm run dev`: start local client and API development servers.
- `npm run build`: build the client and server.
- `npm run lint` and `npm run typecheck`: check style and TypeScript correctness.
- `npm test`: run automated tests against a separate test database.

Document exact installation, migration, seed/reset, and execution commands in `README.md`; commit compatible dependency lockfiles.

## Coding Style & Naming Conventions

Use TypeScript throughout. Adopt two-space indentation, PascalCase React components, camelCase functions and variables, and descriptive feature names. Establish formatter and lint configuration when scaffolding; none exists currently. Validate server inputs with Zod or equivalent. Store prices as integer minor units and enforce roles, ownership, totals, and stock rules server-side.

## Testing Guidelines

No test framework or coverage threshold is configured. Choose compatible tooling and use descriptive `*.test.ts` or `*.test.tsx` filenames. Prioritize API integration tests for checkout transactions, concurrent stock updates, retry idempotency, authorization, archived products, and order transitions. Verify the specification’s acceptance checklist before completion.

## Commit & Pull Request Guidelines

No Git history is available to establish existing conventions. Use concise, imperative commit subjects, such as `Add transactional checkout`. Pull requests should describe behavior, link relevant issues, report checks run and limitations, and include screenshots for UI changes.

## Security & Configuration

Keep secrets server-side and provide `.env.example`. Use synthetic demo accounts, hashed passwords, secure session handling, and clearly labelled simulated payments. Never collect card details or introduce live transactions.

## Efficient Issue Work

- Keep scope limited to the assigned issue, reuse existing patterns, and avoid unrelated refactoring.
- Read required baseline documents and targeted code sections. Reuse information already read; avoid repeated large reads and requests that produce truncated output.
- Run static checks before expensive integration/browser tests. Use focused checks during implementation, then complete required final validation. Rerun checks only when relevant changes, failures, or unresolved concerns justify it; reuse successful build/check results when their inputs are unchanged.
- Avoid repeated short polling of processes or review agents; use completion notifications or appropriately sized waits while keeping the user informed.
- Keep progress updates, validation records, and final reports concise. Record actual commands/results and material limitations without repeating implementation details across documents.

## Git, Issues, and PRs

Required hierarchy: `feature/* -> dev -> main`.

The user owns branch preparation, GitHub issue/project updates, staging, commits, pushes, PR creation/updates, CI monitoring, and merges. Agents may inspect Git/GitHub read-only, but must not perform Git or GitHub mutations unless the user explicitly delegates the specific work. Approval to apply review fixes alone does not authorize staging, committing, or other Git/GitHub mutations.

For issue work, implement on the user-prepared feature branch. Inspect its name, status, and base read-only; if it is missing, incorrect, or not based on up-to-date `dev`, report the discrepancy and ask the user to prepare it. Preserve unrelated user changes.

The user follows this delivery workflow unless explicitly delegating individual steps:

1. Move the issue's GitHub Project card to **In Progress**.
2. Create `feature/<issue-number>-<short-description>` from up-to-date `dev` (`git checkout dev`, `git pull origin dev`, then create the branch). Never branch from `main` or commit directly to `dev`/`main`.
3. Use scoped Conventional Commits and include `Closes #<issue-number>` in the commit body.
4. After completion and passing relevant checks, merge the feature into `dev` with `--no-ff`, then push `dev`.
5. Close the issue with a comment identifying the feature branch and `dev` merge target; move its card to **Done**.
6. Update `main` only by merging `dev`.

PRs require a concise description, linked issue, test commands/results, screenshots or recordings for Flutter UI changes, and explicit migration/environment/service/device-networking requirements (including Firebase, Stripe, or Maps where applicable).

## Mandatory Pre-Commit Review

Before staging or committing:

1. Run the `senior-code-reviewer` agent on every changed file.
2. List every issue or suggestion with a short description.
3. List the findings and pause for the user's fix selection before applying review fixes or handing off for staging/commit.
4. Apply selected fixes, validate affected behavior, and have the reviewer check the fixes. Present any new findings for selection; avoid repeating unchanged checks or reviews.
5. Complete review and user selection before staging or committing; exclude unrelated user changes. Staging and committing remain the user's responsibility unless explicitly delegated.

## Mandatory Completion Summary

At implementation handoff, report the following concisely. State that Git/GitHub delivery steps remain with the user, and never claim unverified CI, merge, push, issue closure, or project-card completion. If delivery is explicitly delegated, update the report after those steps are verified.

- **Why:** product/business reason.
- **What:** endpoints, behavior, and key decisions.
- **How:** approach, patterns, and non-obvious choices.
- **Validation:** exact checks/results and remaining limitations.
- **Modified files:** every created/changed file with a one-line description.

These rules are mandatory for all contributors and agents.
