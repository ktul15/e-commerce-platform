# E-commerce storefront and admin dashboard — MVP project specification

Build a polished single-retailer home and lifestyle store that demonstrates a complete shopping and fulfilment workflow. Target: retailers and small online brands. Suggested build budget: 4–5 focused days; no production marketplace features.

## Implementation contract (read before coding)

This is a publicly demonstrable freelance portfolio application, not a production SaaS or a coding tutorial. Implement only the requirements below, in the listed order. A complete, reliable small application is preferable to a broad unfinished one. Treat everything in the exclusions as out of scope. Do not invent features or change the database. If a genuine blocker needs a scope change, document it and ask before expanding. Inspect the repository first; preserve compatible existing code, conventions and instructions.

**Stack:** React + TypeScript (Vite), Tailwind CSS, shadcn/ui as useful, React Router, TanStack Query; Node.js + Express + TypeScript; PostgreSQL + Prisma ORM. Use Zod or equivalent for server-side request validation. Use a single repository with `client/` and `server/`, a simple npm workflow, and a REST API under `/api`. No microservices, queues, Redis, Kubernetes, GraphQL or elaborate architecture. Organize backend by feature (route, handler/service and data access where useful); do not create empty abstraction layers. Prefer stable compatible dependency releases and lockfiles.

**UI:** Design a distinct brand, responsive mobile and desktop layouts, a coherent type/color system, realistic seeded content, and clear calls to action. Build real working controls, not static placeholders. Provide loading, empty, validation, success and failure states. Make keyboard navigation, form labels, focus states and contrast usable. Use original, licensed or placeholder media with attribution where needed; avoid recognizable copies of existing software. Use seeded images or local placeholders, not unreliable hotlinks.

**Authentication and safety:** Email/password with hashed passwords (bcrypt or Argon2), server-enforced role and ownership checks, and secure session cookies (HttpOnly, Secure in production, appropriate SameSite policy, CSRF protection for cookie-authenticated mutations when needed). Include sign-out; omit social login, password reset and email verification for this demo. Never trust client-supplied role, totals, ownership or derived values. Validate IDs and inputs, use safe ORM/query APIs, bounded pagination, consistent JSON errors, and reasonable login throttling. Keep secrets server-side. No real customer data, credentials, or live financial transactions. Seed demo users; publicly shared demos should use isolated or periodically reset synthetic data and restrict abuse-prone operations. Document any remaining demo limitations.

**Workflow:** Use `README.md` with install/run/build/test steps, environmental variables in `.env.example`, database setup, seed/reset commands, demo credentials, screenshots checklist and deployment notes. Include a predictable seed that creates a useful demo without network services. Provide npm scripts for development, build, lint/typecheck and tests; PostgreSQL projects must include checked-in schema/migrations, MongoDB projects schema validation and indexes. Use a separate test database and test core API flows against it. No real service credentials required to run the core demo; any optional provider must be clearly configured and failures handled honestly. Do not claim to have deployed unless actually deployed.

**Depth and stopping rule:** Implement the listed MVP pages, flows, validations and acceptance tests; avoid speculative extensibility. Prefer a few shared components over a custom design system. Budget one focused pass on UI polish after core functionality works. Stop when the project-specific checklist and the definition of done pass. If an integration cannot run, preserve the working local mode and document precisely what has not been verified.

## Roles and demo paths
- Guest: browse/search and view products.
- Customer: maintain a cart, check out, and view own orders.
- Admin: manage catalogue, inventory and fulfilment; cannot impersonate customers.
- Seed 16–24 products across 4 categories, 2 customer accounts, 1 admin and 8 historical orders with varied statuses. Use one currency (INR) and one fixed domestic shipping fee displayed before checkout; no tax calculation.

## Required pages and features
| Page | Required behavior |
|---|---|
| Home / catalogue | Hero, category navigation, product cards, text search, category and price filters, sort by price/newest, pagination. |
| Product detail | Image gallery (1–3 images), description, price, available stock, quantity and add-to-cart. |
| Cart | Update quantity, remove items, subtotal/shipping/total; keep cart in browser local storage; server recalculates on checkout. |
| Checkout | Signed-in customer, contact/shipping address form, order review, clearly labelled simulated payment. |
| Order confirmation / account | Confirmation and own order history/detail with status. |
| Admin dashboard | Total orders, simulated paid revenue, low-stock count, recent orders. |
| Admin products | Create/edit/archive product, category, price, inventory and image URLs; search/list. |
| Admin orders | Filter by status and update fulfilment state; inspect order contents. |

## Data model and rules
- User (id, email unique, password hash, name, role CUSTOMER/ADMIN).
- Category (id, name, unique slug).
- Product (id, categoryId FK, unique slug, name, description, imageUrls, priceMinor integer, stock integer >= 0, active, timestamps).
- Order (id, userId FK, immutable shipping address snapshot, subtotalMinor, shippingMinor, totalMinor, paymentMode DEMO, paymentStatus DEMO_PAID, status PLACED/SHIPPED/DELIVERED, unique checkout token, timestamps).
- OrderItem (orderId FK, productId FK, product name and unit price snapshots, quantity).
- Store money as integer minor units; quantities must be positive bounded integers. Archived products are hidden from public listings but remain in historical orders.
- Checkout must use a DB transaction, with atomic conditional stock decrements (stock >= requested quantity), server-side price lookup and order/item creation. Roll back all effects if any item is unavailable. Checkout token is unique; retries by the same customer return the existing order, never charge/decrement twice. Reuse of a token by a different user must fail.
- Status progresses only PLACED -> SHIPPED -> DELIVERED; no cancellations/refunds in this MVP.
- Payment is deliberately simulated; label checkout button and all payment displays as demo. Do not collect card details. Stripe test Checkout is a later enhancement, not required or to be started here.

## REST surface
- Auth: POST /auth/register, /auth/login, /auth/logout; GET /auth/me.
- Public: GET /categories, /products (q, category, minPrice, maxPrice, sort, page), /products/:slug.
- Customer: POST /orders (items, address, checkoutToken); GET /orders, /orders/:id.
- Admin: GET /admin/dashboard, /admin/products, /admin/orders, /admin/orders/:id; POST /admin/products; PATCH /admin/products/:id, /admin/orders/:id/status.
Use standard response codes (201 create, 400 validation, 401/403 auth, 404 not found, 409 stock or conflict).

## Implementation sequence
1. Set up schema, migrations, seed, session auth and shared page layout.
2. Build catalogue and detail APIs/UI, filters and functional cart.
3. Implement transactional checkout, confirmation and history.
4. Build admin products, order transitions and summary dashboard.
5. Test checkout concurrency/retry and role checks; polish responsive UI.

## Acceptance checklist
- Search and filters return correct results, archived products are hidden.
- Add/edit/remove cart quantities; a checkout creates order snapshots and decreases stock exactly once.
- Tampered prices are ignored, two simultaneous orders for the final item cannot both succeed, and a multi-item stock failure creates no partial order.
- Successful repeat checkout with same token returns existing order; customer cannot see another user's orders or access admin.
- Admin can create/edit/archive a product and progress order status; invalid transitions fail.
- Complete a customer purchase and admin fulfilment entirely with demo data.

## Excluded
Multi-vendor sellers, real payments, coupons, wishlists, reviews, returns/refunds, tax/GST engine, shipping carrier APIs, variants, subscriptions, product recommendations, email delivery, warehouse management, accounting integration.

## Definition of done (all required)

- [ ] Clean checkout can install, configure, migrate/initialize, seed and run using README instructions.
- [ ] Every listed page and in-scope action works with realistic persisted data, with responsive layouts and no dead controls or placeholder text.
- [ ] Role/ownership enforcement and input validation are server-side; unauthorized attempts fail; errors are handled; secrets are absent from the repository.
- [ ] Core acceptance tests below and lint/typecheck/build pass; note any unverified external service rather than asserting success.
- [ ] Demo is easy to explore via documented synthetic credentials; no live charges, unsolicited messages, or real personal data.
- [ ] README includes features, limitations, architecture/DB choice, demo walkthrough, screenshots to capture, and deployment configuration. Provide local demo instructions even if external deployment is unavailable.
- [ ] No out-of-scope features; stop implementation after these conditions. Summarize completed work, tests run, known limitations and exact start commands in the final Codex response.
