# DigiTiles — frontend

Bengali-first marketplace for verified tiles and building materials: customers, partners (showroom, dealer,
supplier, manufacturer, transport), professionals (engineer, contractor, mistri, skilled worker) and a separate,
protected admin console. **Frontend only** — every API call is served by a typed mock API until the real backend exists.

## Deploy to Cloudflare (Workers)

The app runs on Cloudflare Workers through the [OpenNext adapter](https://opennext.js.org/cloudflare)
(`open-next.config.ts`, `wrangler.jsonc`). No R2 bucket, KV namespace or secret is needed: the mock API runs inside
the Worker and demo data lives in the visitor's browser.

**From the dashboard (Workers & Pages → Create → Import a repository):**

| Setting        | Value                                                        |
| -------------- | ------------------------------------------------------------ |
| Root directory | _(empty — repository root)_                                  |
| Build command  | `npm run cf:build`                                           |
| Deploy command | `npx opennextjs-cloudflare deploy`                           |
| Worker name    | `digitiles-frontend` (must match `name` in `wrangler.jsonc`) |

Node 22 is selected by `.nvmrc`. One **build** variable is required: `NEXT_PUBLIC_SITE_URL`, the site's live https
origin (sitemap, robots.txt and hreflang links use it). The build stops without it, or with a placeholder domain.

**Sign-in on a deployed site needs the real backend.** A production build never accepts the demo accounts below: the
mock API runs in the visitor's browser and cannot protect an account, so without `NEXT_PUBLIC_REAL_API_URL` the
deployed site signs no one in and `/admin` answers 404. Set `NEXT_PUBLIC_REAL_API_URL` (see `.env.example`) to
enable real accounts; admins are created on the backend with `npm run create-admin`. Never set
`NEXT_PUBLIC_DEMO_ACCOUNTS` or `NEXT_PUBLIC_SHOW_DEV_PANEL` in Cloudflare (the build refuses both for a public origin).

**From your computer:**

```bash
npx wrangler login
npm run deploy          # build + deploy
npm run preview         # build + run locally in the Workers runtime (http://localhost:8787)
```

## Run locally

You need [Node.js 20 or newer](https://nodejs.org).

```bash
cp .env.example .env.local
npm install
npm run dev          # http://localhost:3000  (/bn Bangla, /en English)
```

### Demo accounts (local development only, password `demo1234`)

They work in `npm run dev` and in a localhost production build with `NEXT_PUBLIC_DEMO_ACCOUNTS=true` (the e2e suite),
never on a deployed site.

| Email                     | What you see                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `customer@digitiles.test` | Customer account: RFQs, quotations (#DT-2041), orders, bookings, projects                        |
| `partner@digitiles.test`  | Partner workspace (Gulshan Tiles Gallery, verified showroom)                                     |
| `pending@digitiles.test`  | Partner application under review — gateway status page, no workspace                             |
| `pro@digitiles.test`      | Professional workspace (Rafiqul Islam, tile mistri)                                              |
| `multi@digitiles.test`    | Customer + professional approved, partner pending — workspace switcher shows approved roles only |
| `admin@digitiles.test`    | Admin console. Sign in at **/bn/admin/login** (never linked), MFA code `123456`                  |

OTP / reset codes in the demo are always `123456`. Demo data is kept in your browser; the **dev panel**
(bottom-left button in development) can sign in as any identity, add latency or random failures, and reset the data.

## Stack

Next.js 15 App Router · TypeScript strict · Tailwind CSS with the kit's tokens · shadcn-style UI on Radix ·
TanStack Query · React Hook Form + Zod · next-intl (bn default, en) · MSW mock API · Vitest · Playwright (390 px and 1440 px).

## How it is organised

```
src/
  app/[locale]/(public)       public site, auth, tools (visualizer, AR, calculator, AI)
  app/[locale]/(customer)     /account/*, /rfq/new, /cart, /checkout
  app/[locale]/(partner)      /partner/*  (noindex, role-guarded)
  app/[locale]/(professional) /pro/*      (noindex, role-guarded)
  app/[locale]/(admin)        /admin/login, /admin/mfa, /admin/*  (separate login, never linked)
  app/[locale]/design-preview dev-only: all 31 Figma screens next to their routes
  contracts/   Zod schemas = the API contract (every response is parsed)
  domain/      pure rules: calculator, totals, single-lot selection, state machines, demand, access
  services/    the only place that talks to the API (components never call fetch)
  hooks/       TanStack Query hooks over services
  mocks/       MSW handlers + fixtures implementing the domain rules
  messages/    source/*.json holds [bn, en] pairs; bn.json / en.json are generated
  components/  ui/ (primitives), domain/, layout/, and per-area components
  components/vendors/  Catalogues section: vendor grid, catalogue cards, page viewer (no vendor-specific code)
vendors/       one folder per curated vendor: vendors/<slug>/vendor.json (see vendors/README.md)
public/vendors/  catalogue page images: <slug>/<id>/p-001.jpg …
scripts/vendors/ vendor:import — validates, places images, merges vendor.json, regenerates src/lib/vendors.ts
design/        the Figma kit: 31 SVGs, inventory spreadsheet, flows
docs/          inventory status, OpenAPI file, design tokens
tests/         unit/ (Vitest) and e2e/ (Playwright)
```

## Product rules the UI enforces (and the backend must enforce too)

- **Quotations are immutable.** Sending a change creates a new version; accepting locks a version, freezes a
  commercial snapshot (content hash shown on the order) and reserves stock. Accept uses an idempotency key.
- **One order, one lot.** Quantity must come from a single lot (same shade and caliber); otherwise the UI says so
  and offers alternatives. Implemented in `src/domain/lots.ts`.
- **Explicit state machines** for RFQs, quotations, orders, products, role memberships and bookings, with the actor
  allowed for each transition (`src/domain/machines.ts`). Every transition writes an append-only audit entry.
- **Roles:** only approved roles open a workspace; pending / needs-info / rejected / suspended show a gateway status
  page. Login routes to the single approved workspace or the backend's default; the switcher lists approved roles only.
  Frontend visibility is never authorization.
- **No personal data on public pages.** Seller contacts are revealed only to signed-in users; customer contacts reach a
  partner only after an order.
- **Verified-only indexing:** `sitemap.ts` lists verified partners and published products only; workspaces are `noindex`.
- **Honest staging:** AR surface detection, image search and the AI assistant are clearly labelled as staged / beta,
  with every failure state designed (permission denied, unsupported device, insecure origin, no camera, offline).
  The assistant cites its sources and shows the model IDs used.

## Security notes

- No tokens or personal data in `localStorage`. The demo stores only the **mock database** there
  (`src/lib/storage.ts`, enforced by an ESLint rule); the real session is an HTTP-only cookie set by the API.
- No secrets in `NEXT_PUBLIC_*` variables — the frontend needs none.
- Strict Content-Security-Policy and security headers in `next.config.ts`; external links use `noopener noreferrer`.
- `?next=` redirects accept same-site relative paths only (`src/lib/redirect.ts`).
- User text is rendered as text (no `dangerouslySetInnerHTML` for user content); CSV exports neutralise formulas.

## Switching to the real backend

```
NEXT_PUBLIC_API_BASE_URL=https://api.example.com
NEXT_PUBLIC_USE_MOCKS=false
```

The API contract is in `docs/openapi.json` (regenerate with `npm run openapi`): it is produced from the exact calls
`src/services` makes and the Zod schemas in `src/contracts`. Money is integer **paisa**; errors carry a bilingual message.

## Scripts

| Command                                                       | What it does                                                                                                                                                         |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                                 | Dev server on port 3000 (rebuilds messages first)                                                                                                                    |
| `npm run build` / `npm start`                                 | Production build / serve                                                                                                                                             |
| `npm run typecheck` · `npm run lint` · `npm run format:check` | CI gates                                                                                                                                                             |
| `npm test`                                                    | Vitest: calculator, totals, lots, machines, access, demand, formatters, schemas, i18n parity, contrast                                                               |
| `npm run e2e`                                                 | Playwright: the 12 critical flows + role access at 390 px and 1440 px (build first with `.env.local` copied from `.env.example`: localhost site URL + demo accounts) |
| `npm run messages`                                            | Regenerate `src/messages/bn.json` and `en.json` from `src/messages/source`                                                                                           |
| `npm run openapi`                                             | Regenerate `docs/openapi.json`                                                                                                                                       |
| `npm run inventory`                                           | Print coverage of the 213-row screen inventory                                                                                                                       |
| `npm run vendor:import <slug> <folder> [--move]`              | Import a vendor's converted catalogues (see [Catalogues](#catalogues))                                                                                               |

To add or change copy, edit `src/messages/source/*.json` (each entry is `["বাংলা", "English"]`) and run
`npm run messages`. `node scripts/check-messages.mjs` lists any key used in code but missing from the messages.

## Catalogues

**Catalogues** is a top-level nav item (desktop and mobile). `/catalogues` lists curated dealers and partners
(`featured` vendors, sorted by `order`); `/catalogues/<slug>` shows a vendor's catalogue cards (cover, title, page
count, **View** and **Download**) with a title search; `/catalogues/<slug>/<id>` is a simple page-by-page viewer
(arrows, ← → keys, swipe, `?page=N` deep links, thumbnail grid). Pages are images converted from the PDFs ahead of
time: no PDF rendering, zoom code or viewer library. Each vendor is also a verified partner of its type in the mock
API, and its partner profile links to its catalogues.

**Data layout**

```
vendors/<slug>/vendor.json                      name, partnerType, featured, order, logo, about, catalogues[]
public/vendors/<slug>/<id>/p-001.jpg …          full pages, 1200 px wide (p-001 = cover and grid tile)
src/lib/vendors.ts                              generated static imports (Workers have no filesystem at runtime)
```

**Add a vendor or catalogues**

1. Convert each PDF to page images with Poppler's `pdftoppm` into the layout above (an input folder with
   `converted/catalogues.csv` and one `converted/<id>/` folder per catalogue with its `p-NNN.jpg` pages).
2. `npm run vendor:import <slug> <path-to-converted-folder>` — validates everything first, then copies the images,
   creates or merges `vendors/<slug>/vendor.json` and regenerates `src/lib/vendors.ts`. Use `--move` for data that
   is already committed in this repository.
3. Reorder or retitle catalogues (and set name, logo, about, `featured`, `order`) in `vendor.json`; re-imports keep
   these edits.
4. Commit. Full details and options: [`vendors/README.md`](vendors/README.md).

**Downloads:** `downloadUrl` currently points to Google Drive direct-download links. To self-host later (for example
in Cloudflare R2), replace that field; an empty value hides the Download button.

The tile-size (`Resolution`) column in the source CSVs is intentionally not imported or shown.

**Vendors:** Probity (manufacturer) is the first vendor, with 46 catalogues. Its logo and about text are placeholders
(`TODO` values in `vendors/probity/vendor.json`, hidden on the site) until Probity supplies them.

## Status

- **Inventory:** `docs/inventory/inventory.csv` tracks all 213 rows (DT-001 … DT-213) with the kit's statuses:
  201 in QA, 11 in development (AR surface detection and placement, AI assistant pipeline, image storage, product
  photo gallery — all need backend or engine work), 1 not started (DT-112 team/staff access, "if supported").
- **Tests:** 68 unit tests and 42 Playwright tests (12 flows + role access + admin-link check, at two widths) pass locally.
- **Catalogues:** new top-level section with Probity's 46 catalogues (2,323 pages) and a generic import for more
  vendors; covered by its own unit and Playwright tests.
- **Not done here:** no Vercel preview deployment was created; screenshot comparison against the SVGs and axe checks
  in CI are not wired yet.

### Decisions still open (spec Section 17)

Backend target (Workers/D1/Firebase vs NestJS/PostgreSQL) · Bengali quality of the AI model · transport as a partner
type · required verification documents · payment gateway and VAT invoice contents · meaning of পিন বোর্ড / নির্মাণ গাইড ·
dealer billing · market statistics and sources, wastage defaults, moderation turnaround, dark-theme colours ·
product photos, videos, copy and domain.
