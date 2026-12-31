# Hearth & Home

Single-retailer home and lifestyle portfolio demo. The repository provides the React client, Express API, TypeScript npm workspace and PostgreSQL/Prisma schema and repeatable synthetic demo fixtures. Authentication APIs are available; catalogue, carts, checkout and admin features are future issues. No purchases or payments are available.

## Requirements and installation

Use Node.js 22.18+ within the 22.x release line, or Node.js 24+ (Node 24 LTS recommended), and npm 10+. Node 23 is unsupported. From the repository root:

```sh
npm ci
cp client/.env.example client/.env
cp server/.env.example server/.env
# Edit server/.env: set DATABASE_URL and a unique SESSION_SECRET.
# Generate the secret with: openssl rand -hex 32
npm run db:migrate -w server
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

Scaffold tests have no database dependency and use synthetic responses only. Database constraint tests run separately with `npm run test:db -w server` against a dedicated database (see below). Seed integration tests run separately with `npm run test:seed -w server` against the same dedicated test database. `npm run test:session -w server` applies migrations and checks session persistence across store recreation, expiry and deletion in that database. It cleans up its own synthetic session row.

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
npm run db:seed -w server
npm run test:db -w server
npm run test:seed -w server
npm run test:session -w server
```

`db:migrate` applies checked-in migrations without requiring a shadow database. `npm run db:migrate:dev -w server -- --name descriptive_name` creates future migrations locally and requires permission to create a shadow database. Do not use `db push`: the initial migration includes SQL CHECK constraints Prisma cannot express. Generate the client after installing dependencies or changing the schema. Prisma CLI/client are pinned together to 6.19.3. Root npm overrides constrain its configuration dependencies to patched Effect 3.22.6 and deepmerge-ts 8.0.2; CLI validation, generation and migration are checked against this combination. Recheck these overrides when upgrading Prisma. [Prisma 6 connection documentation](https://www.prisma.io/docs/orm/v6/reference/connection-urls).

The database test requires `TEST_DATABASE_URL`, rejects names without an `_test` suffix and the development database name, applies migrations, and rolls back synthetic fixtures. It never falls back to `DATABASE_URL`. It uses the real PostgreSQL engine to check constraints, foreign keys, enums, uniqueness and historical product snapshots.

### Demo seed and reset

After migrating and generating the Prisma client, run `npm run db:seed -w server`. No network services are used to create fixtures. The seed creates 20 products (5 per category: Living, Dining, Bedroom, Workspace), 2 customers, 1 admin, and 8 historical orders across PLACED, SHIPPED and DELIVERED. It includes low-stock, out-of-stock and archived products; archived items remain in historical orders. Product stock is the fixed remaining inventory after historical purchases, not decremented on each seed. Amounts are INR integer paise, with fixed domestic shipping of ₹99 (`9900` minor units), and no tax. Every payment is `DEMO` / `DEMO_PAID`; no card details or live payments exist.

All three synthetic accounts use password **`HearthDemo!2026`**, stored as bcrypt hashes with cost 12:

| Email                | Role     |
| -------------------- | -------- |
| `asha@example.test`  | Customer |
| `rohan@example.test` | Customer |
| `admin@example.test` | Admin    |

These accounts can sign in through the authentication API; sign-in UI is a future issue. Never reuse these public demo credentials for a real account. Addresses and contact details are synthetic and unsuitable for delivery. Four original SVG category illustrations live in `client/public/media/`; no attribution or image downloads are required. They are illustrative placeholders shared by products within each category.

**Safety:** both commands require a loopback PostgreSQL host (`localhost`, `127.0.0.1` or `::1`), a database named `hearth_home` or ending in `_demo` / `_test`, and `NODE_ENV` unset, `development` or `test`. Only the optional `schema=public` URL query parameter is accepted. Hosted databases and production environments are refused. These guards reduce accidents; a local tunnel can still reach a remote database, so verify the target is disposable. Stop the API before seeding/resetting.

- `npm run db:seed -w server` restores fixture rows in one transaction and refuses any non-fixture user/category/product/order IDs. **It overwrites edits to demo records**, including passwords, stock and order state. IDs, dates, contents and totals repeat exactly; bcrypt salts/hashes are freshly generated each time.
- `npm run db:reset -w server` prompts for **`reset DATABASE_NAME`** (for example, `reset hearth_home`). A matching answer deletes **all application data** in the selected database and restores the same fixtures in one transaction, including removal of newly registered users, products and orders. Any other answer cancels. There is no force flag. It preserves the schema/migration history; apply migrations first. Do not use on valuable data.
- Failures roll back fixture changes. Non-fixture data requires the explicitly confirmed reset rather than seed. Transactions use serializable isolation; concurrent conflicting writes may cause a safe failure, after which rerun with the API stopped.

`npm run test:seed -w server` requires `TEST_DATABASE_URL` with an `_test` suffix, distinct from the development database name. It applies migrations, tests repeated fixture restoration, hashes, media, totals, rollback and data guards, and rolls back its fixture changes. Never point test configuration at valuable data.

The five business models are User, Category, Product, Order and OrderItem. The separate `Session` table stores server-side sessions and is managed by connect-pg-simple. IDs are UUIDs; order items use an order/product composite key. Money uses PostgreSQL integers in INR minor units. SQL checks enforce nonnegative prices, stock and order amounts, consistent order totals, and positive integer quantities. Foreign keys restrict deletion of referenced records; archive products via `active` instead. Shipping addresses are JSON snapshots, and item names/prices are independent snapshots. Address validation/immutability, quantity bounds, authorization, checkout transactions and status transitions will be enforced by the later API issues; these business endpoints remain future issues.

## Structure and configuration

- `client/`: React, Vite, Tailwind CSS, React Router and TanStack Query. Includes a landing page and not-found route.
- `server/`: Express with Zod-validated startup configuration, reusable request validation, JSON errors, PostgreSQL sessions, CSRF protection, login throttling and `/api/health`.
- Root npm workspaces share one checked-in `package-lock.json`; install from the root.

`server/.env` supports `DATABASE_URL` and `TEST_DATABASE_URL` as described above, `PORT` (default 3000), `NODE_ENV` (`development`, `test` or `production`), required `SESSION_SECRET` (at least 32 characters; use a randomly generated value), required `APP_ORIGIN` (exact browser origin without trailing slash), and `TRUST_PROXY_HOPS` (0 by default, or 1 behind exactly one trusted proxy). Production requires an HTTPS origin. Startup errors report invalid variable names without printing values. `client/.env` supports public `VITE_API_BASE_URL` (default `/api`); Vite embeds it at build time. Keep all secrets server-side and do not commit `.env` files. Environment examples contain no credentials.

## Deployment and demo limitations

Build with `npm run build`, run the API with `NODE_ENV=production npm start -w server`, and serve `client/dist` with a static host. Configure the host to fall back to `index.html` for React Router and reverse-proxy `/api` to the API on the same origin. Vite's development proxy is not production hosting. The health endpoint runs without a database connection, but API startup requires database and session configuration; session operations require PostgreSQL and applied migrations. Nothing has been deployed. The health endpoint indicates process availability only, not database readiness.

Demo walkthrough: start both apps, open the home page and verify “Connected and ready.” Stop the API to exercise the failure state after refreshing, then restart it and use “Try again.” Visit an unknown path to verify the return-home link.

Screenshots to capture: home page at desktop/mobile widths, service failure with retry, and not-found page. Full customer-purchase and admin-fulfilment walkthroughs await their implementation issues. Payments will remain clearly labelled simulations with no card collection.

## API security foundations (EC-04)

`GET /api/auth/csrf` creates an anonymous session if needed and returns `{ "csrfToken": "..." }` with `Cache-Control: no-store`. Send it as `X-CSRF-Token` on signed-in POST/PATCH/PUT/DELETE requests. Refresh the token after sign-in: the auth handler must use `establishSession` after verifying credentials to regenerate the session ID and token, and `destroySession` plus cookie clearing for logout. Authentication handlers use these helpers for login, registration and logout. The session contains only a server-assigned user ID and CSRF token; later role/ownership checks must load authoritative data from PostgreSQL.

Sessions persist in PostgreSQL with an eight-hour cookie lifetime, HttpOnly and SameSite=Lax, and Secure in production. Unchanged anonymous requests do not create sessions. Expired rows are periodically pruned. Database failures return generic JSON errors. Seed/reset does not clear the separate session table; stop the API and clear sessions separately when restoring a shared demo. Use a unique server secret per deployment; changing it invalidates existing session cookies.

Mutation requests with a foreign `Origin` or `Sec-Fetch-Site: cross-site` are rejected, including anonymous requests. Signed-in mutations additionally require the session's CSRF token. Same-origin deployment is required; no cross-origin credential access is enabled. Set `APP_ORIGIN` to the browser URL (default `http://127.0.0.1:5173`); using `localhost` instead requires changing it. Serve production over HTTPS and forward the original protocol. Set `TRUST_PROXY_HOPS=1` only if there is exactly one trusted reverse proxy and direct client access to the API is blocked; otherwise forwarded client IP/protocol could be forged.

The `POST /api/auth/login` path is already limited to 10 attempts per IP per 15 minutes, including invalid bodies; excess requests receive JSON 429 with Retry-After. The limiter is in memory for this single-process demo, resets on restart, and is not coordinated across replicas. Configure edge-level throttling before public exposure. Registration uses bcrypt cost 12 and always assigns CUSTOMER.

JSON bodies are limited to 16 KiB; unsupported media types/encodings fail with 415 and oversized bodies with 413. Errors consistently use `{ "error": { "code": "...", "message": "..." } }`, with generic 400/401/403/404/409/500 messages and no raw database errors or stack traces. Known Prisma uniqueness/FK/transaction conflicts map to 409; missing records map to 404. Reusable Zod helpers validate UUIDs, integer quantities 1–99 and pagination (page 1–10000, pageSize 1–100, defaults 1/20). Feature handlers opt into strict schemas through `validate`, reading parsed values from `response.locals.validated`; unknown fields, duplicate query values and invalid numeric formats are rejected. Business routes must use these helpers as they are added.

Session configuration follows [Express session guidance](https://expressjs.com/en/resources/middleware/session/), the [PostgreSQL store documentation](https://github.com/voxpelli/node-connect-pg-simple), and [express-rate-limit configuration](https://express-rate-limit.mintlify.app/reference/configuration).

## Authentication API (EC-05)

- `POST /api/auth/register`: JSON `{ "email": "new@example.test", "password": "SyntheticPass!2026", "name": "Demo Customer" }`; returns 201 `{ "user": { "id", "email", "name", "role" } }` and signs in. Extra fields (including role) are ignored; registration always creates a CUSTOMER. Duplicate email returns 409.
- `POST /api/auth/login`: JSON email/password; returns 200 with the same public user shape. Unknown email or wrong password returns the same generic 401.
- `GET /api/auth/me`: returns the current database user, or 401 if signed out or deleted. Password hashes never appear in responses.
- `POST /api/auth/logout`: requires the CSRF token while signed in; destroys the stored session and clears the cookie, returning 204. Anonymous logout also returns 204.

Email is trimmed and normalized to lowercase. Names are trimmed and limited to 100 characters; passwords require at least 8 characters and at most 72 UTF-8 bytes (bcrypt limit). Preserve cookies between requests and fetch `/api/auth/csrf` after registration/login to obtain the rotated token. Auth responses disable caching. Reusable `requireUser`, `requireRole` and `requireOwner` middleware load current roles from the database and compare resource owners supplied by server-side handlers; future business routes must mount these guards.

Run `npm run test:auth -w server` with the dedicated `TEST_DATABASE_URL` configured above. It applies migrations and tests validation, hashed passwords, duplicate registration, invalid login, session rotation/persistence, CSRF, logout/replay rejection and authoritative role/ownership guards, then removes its synthetic user and sessions. No new migrations or environment variables are required. This demo has no password reset, email verification, sign-in UI or production account management; registration and login each allow 10 attempts per IP per 15 minutes using independent in-memory limits; apply edge abuse controls before public exposure.
