# Hearth & Home

Single-retailer home and lifestyle portfolio demo. Issue #1 provides the React client, Express API and TypeScript npm workspace. Catalogue, authentication, carts, checkout and admin features are future issues. No purchases or payments are available.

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

Scaffold tests have no database dependency and use synthetic responses only. PostgreSQL remains the required database; Prisma schema, migrations, deterministic seed/reset commands and a separate test database will arrive in the database issue. No migration, seed/reset command or demo account exists yet.

## Structure and configuration

- `client/`: React, Vite, Tailwind CSS, React Router and TanStack Query. Includes a landing page and not-found route.
- `server/`: Express with Zod-validated startup configuration, JSON error responses and `/api/health`.
- Root npm workspaces share one checked-in `package-lock.json`; install from the root.

`server/.env` supports `PORT` (default 3000) and `NODE_ENV` (`development`, `test` or `production`). `client/.env` supports public `VITE_API_BASE_URL` (default `/api`); Vite embeds it at build time. Keep all secrets server-side and do not commit `.env` files. Environment examples contain no credentials.

## Deployment and demo limitations

Build with `npm run build`, run the API with `NODE_ENV=production npm start -w server`, and serve `client/dist` with a static host. Configure the host to fall back to `index.html` for React Router and reverse-proxy `/api` to the API on the same origin. Vite's development proxy is not production hosting. No external services are required for this scaffold; nothing has been deployed. The health endpoint indicates process availability only, not database readiness.

Demo walkthrough: start both apps, open the home page and verify “Connected and ready.” Stop the API to exercise the failure state after refreshing, then restart it and use “Try again.” Visit an unknown path to verify the return-home link.

Screenshots to capture: home page at desktop/mobile widths, service failure with retry, and not-found page. Full customer-purchase and admin-fulfilment walkthroughs await their implementation issues. Payments will remain clearly labelled simulations with no card collection.
