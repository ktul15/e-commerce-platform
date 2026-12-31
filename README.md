# Hearth & Home

Single-retailer home and lifestyle portfolio demo. The repository provides the React client, Express API, TypeScript npm workspace and initial PostgreSQL/Prisma schema. Catalogue, authentication, carts, checkout and admin features are future issues. No purchases or payments are available.

## Requirements and installation

Use Node.js 22.18+ within the 22.x release line, or Node.js 24+ (Node 24 LTS recommended), and npm 10+. Node 23 is unsupported. From the repository root:

```sh
npm ci
cp client/.env.example client/.env
cp server/.env.example server/.env
npm run dev
```

Open http://127.0.0.1:5173. Vite forwards `/api` to http://127.0.0.1:3000; `GET /api/health` returns `{"status":"ok"}`. The home page displays connection/loading/failure states and a retry control. Stop both development servers with Ctrl+C. Ports 5173 and 3000 must be free. If changing the API port, also update the Vite proxy target.

## Commands

Run from the repository root:

| Command                                               | Purpose                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                                         | Run Vite and the watched API together; stop both when either exits. |
| `npm run lint`                                        | ESLint and Prettier checks.                                         |
| `npm run format`                                      | Format workspace files.                                             |
| `npm run typecheck`                                   | Check both TypeScript projects.                                     |
| `npm test`                                            | Run client health-fetch and API integration tests.                  |
| `npm run build`                                       | Build client into `client/dist` and API into `server/dist`.         |
| `npm start -w server`                                 | Start the built API.                                                |
| `npm exec -w client -- vite preview --host 127.0.0.1` | Preview the built client locally (not a production server).         |

Scaffold tests have no database dependency and use synthetic responses only. Database constraint tests run separately with `npm run test:db -w server` against a dedicated database (see below). Deterministic seeds and demo accounts belong to a later issue; no seed command exists yet.

## PostgreSQL setup

Use PostgreSQL 16+ and a local role with permission to create databases. For example, using the PostgreSQL command-line tools:

```sh
createdb hearth_home
createdb hearth_home_test
```

Edit `server/.env`: set `DATABASE_URL` to `postgresql://USER:PASSWORD@127.0.0.1:5432/hearth_home?schema=public` and `TEST_DATABASE_URL` to the same server with database `hearth_home_test`. Replace USER/PASSWORD with your local role credentials; percent-encode special characters. For local passwordless authentication, omit `:PASSWORD`. Use your provider's required TLS settings for hosted PostgreSQL. These variables remain server-side.

From the repository root:

```sh
npm run db:validate -w server
npm run db:generate -w server
npm run db:migrate -w server
npm run test:db -w server
```

`db:migrate` applies checked-in migrations without requiring a shadow database. `npm run db:migrate:dev -w server -- --name descriptive_name` creates future migrations locally and requires permission to create a shadow database. Do not use `db push`: the initial migration includes SQL CHECK constraints Prisma cannot express. Generate the client after installing dependencies or changing the schema. Prisma CLI/client are pinned together to 6.19.3. Root npm overrides constrain its configuration dependencies to patched Effect 3.22.6 and deepmerge-ts 8.0.2; CLI validation, generation and migration are checked against this combination. Recheck these overrides when upgrading Prisma. [Prisma 6 connection documentation](https://www.prisma.io/docs/orm/v6/reference/connection-urls).

The database test requires `TEST_DATABASE_URL`, rejects names without an `_test` suffix and the development database name, applies migrations, and rolls back synthetic fixtures. It never falls back to `DATABASE_URL`. It uses the real PostgreSQL engine to check constraints, foreign keys, enums, uniqueness and historical product snapshots.

To reset **only disposable local development data**, run `npm exec -w server -- prisma migrate reset --skip-seed`; this deletes all data in `DATABASE_URL`, reapplies migrations and prompts for confirmation. There is no seed yet.

The five models are User, Category, Product, Order and OrderItem. IDs are UUIDs; order items use an order/product composite key. Money uses PostgreSQL integers in INR minor units. SQL checks enforce nonnegative prices, stock and order amounts, consistent order totals, and positive integer quantities. Foreign keys restrict deletion of referenced records; archive products via `active` instead. Shipping addresses are JSON snapshots, and item names/prices are independent snapshots. Address validation/immutability, quantity bounds, authorization, checkout transactions and status transitions will be enforced by the later API issues; this issue adds no endpoints.

## Structure and configuration

- `client/`: React, Vite, Tailwind CSS, React Router and TanStack Query. Includes a landing page and not-found route.
- `server/`: Express with Zod-validated startup configuration, JSON error responses and `/api/health`.
- Root npm workspaces share one checked-in `package-lock.json`; install from the root.

`server/.env` supports `DATABASE_URL` and `TEST_DATABASE_URL` as described above, `PORT` (default 3000) and `NODE_ENV` (`development`, `test` or `production`). `client/.env` supports public `VITE_API_BASE_URL` (default `/api`); Vite embeds it at build time. Keep all secrets server-side and do not commit `.env` files. Environment examples contain no credentials.

## Deployment and demo limitations

Build with `npm run build`, run the API with `NODE_ENV=production npm start -w server`, and serve `client/dist` with a static host. Configure the host to fall back to `index.html` for React Router and reverse-proxy `/api` to the API on the same origin. Vite's development proxy is not production hosting. The health scaffold runs without a database connection; database commands require PostgreSQL. Nothing has been deployed. The health endpoint indicates process availability only, not database readiness.

Demo walkthrough: start both apps, open the home page and verify “Connected and ready.” Stop the API to exercise the failure state after refreshing, then restart it and use “Try again.” Visit an unknown path to verify the return-home link.

Screenshots to capture: home page at desktop/mobile widths, service failure with retry, and not-found page. Full customer-purchase and admin-fulfilment walkthroughs await their implementation issues. Payments will remain clearly labelled simulations with no card collection.
