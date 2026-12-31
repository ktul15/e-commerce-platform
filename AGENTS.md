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
