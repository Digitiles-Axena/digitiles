# Frontend ↔ backend compatibility

The frontend was built first, against a mock API (`frontend/src/contracts`, `frontend/src/mocks`). The Express backend
(`backend/`, documented in [api.md](./api.md)) came later with a different shape. This page records how the two are
connected today and what is still mock-only.

## How to switch on the live backend

Set these in `frontend/.env.local` (local) or the Cloudflare build environment (deployed), then **rebuild**
(`NEXT_PUBLIC_*` values are inlined at build time):

| Variable | Example | Meaning |
|---|---|---|
| `NEXT_PUBLIC_REAL_API_URL` | `http://localhost:5000` | Backend base URL, no `/api` suffix. Empty = everything stays on mocks. |
| `NEXT_PUBLIC_REAL_AREAS` | `auth,catalog` | Optional. Areas that use the backend. Default: all areas below. |

Backend side: `FRONTEND_URL` must contain the frontend's exact origin. Several origins can be given, separated by commas
(`http://localhost:3000,https://your-site.workers.dev`). The deployed frontend needs a public **HTTPS** backend
(a deployed site cannot call `http://localhost:5000`).

Areas not listed below keep using the mock API (MSW), in the browser and on the server, exactly as before.

## What talks to the backend

| Area (`REAL_AREAS`) | Frontend call | Backend endpoint | Notes |
|---|---|---|---|
| `auth` | login | `POST /api/auth/login` | Email only. Phone sign-in does not exist in the backend. The token is stored in `localStorage` and sent as `Authorization: Bearer`. |
| `auth` | register | `POST /api/auth/register` | Needs an email. The name becomes the (unique) username. A partner/professional signup also files the role application. No OTP step: the user is signed in at once. |
| `auth` | session | `GET /api/auth/me` | Rebuilt into the frontend `Session`. Every role the backend returns is `approved`. |
| `auth` | logout | – | Clears the stored token. |
| `catalog` | categories | `GET /api/categories` | Slug is derived from the name. |
| `catalog` | products, trending, suggest | `GET /api/products` | Category slug/id is resolved to the category **name**. Prices go to the backend in taka, come back as paisa. Size, finish, in-stock and sort are applied in the browser on up to 100 products. |
| `catalog` | product detail | `GET /api/products/:id` | The product id is the URL slug. Dealer listings become offers. |
| `catalog` | brands | `GET /api/products` | No brands endpoint: distinct brands on the first 100 products. |
| `role-applications` | apply, my applications | `POST /api/role-applications`, `GET …/mine` | |
| `role-applications` | admin list, decide | `GET/PATCH /api/admin/role-applications` | Approve or reject only. |
| `partner-listings` | dealer products page | `GET/PATCH/DELETE /api/partner/listings`, `POST /api/partner/listings` | Dealer's own listings: add (pick an existing product + price), edit price/availability, delete (with confirmation). A dealer does not create products; an admin does. |
| `admin-catalog` | catalogue screen | `GET/POST/PATCH/DELETE /api/admin/categories`, `GET /api/categories` | Add, edit and delete categories. Deleting one that still has products is refused by the backend and the reason is shown. Adding a brand is not supported (brand is a text field on a product). |
| `admin-catalog` | catalogue screen | `POST/PATCH/DELETE /api/admin/products` | Add, edit and delete products. Edits send only the changed fields. Deleting a product also deletes its dealer listings (the dialog says how many). |
| `calculator` | tile calculator | `POST /api/calculator/tiles` | Sends net area (after deductions), coverage per box, wastage %, pieces per box. Public, no token. |
| `calculator` + `auth` | tile calculator, "AI installation advice" | `POST /api/calculator/advice` | Shown only when both areas are live (it needs the backend token). Asked on a button press: room type, surface, language and the same numbers as above. Signed-out users get a sign-in link. 429 (10 per hour per user) shows a "try again later" message; `advice: null` (Gemini not configured or failing) shows "not available right now". Backend needs `GEMINI_API_KEY` and `GEMINI_MODEL` (e.g. `gemini-3.5-flash-lite`; new keys cannot use 2.5 models). The reason for a failed request is printed in the backend log. |

Roles: `CUSTOMER`/`PARTNER`/`PROFESSIONAL`/`ADMIN` map to lower-case workspaces; `LOGISTICS` maps to a partner with
subtype `transport`. After an admin approves a role, the user must log in again (the role is in the token).

## Known gaps with the live backend

- **Not in the backend yet** (stay on mocks): RFQs, quotations, cart, checkout, orders, bookings, projects, professional
  dashboard, notifications, uploads, reviews, partner directory/storefront, CMS, AI assistant (`/assistant`), visualizer, admin stats/moderation/audit.
  In mixed mode these screens use mock data and a mock session, which does not know the real signed-in user, so signed-in
  mock pages (cart, orders…) can show empty or error states. Use mock mode for demos of those flows.
- **Not available live:** MFA, OTP, forgot/reset password, demo accounts. Their screens are hidden or answer with a clear
  "not available yet" message.
- **Product data the backend lacks** is filled with neutral defaults: placeholder swatch, rating 0, VAT 0, 1 piece per box,
  no lots. Because the backend tracks availability per dealer listing and not per lot, the stock box on a product page
  can read "out of stock" even when a dealer lists it as in stock. A product with no dealer listing has price 0 (no price yet).
- **Calculator:** it still computes in the browser first (instant preview). With the `calculator` area on, the page also calls `POST /api/calculator/tiles` (net area, box coverage, wastage) and shows the server's box count; if the server cannot be reached it keeps the in-browser result and says so. AI advice is a separate button (see the table) and is never requested automatically.

## Moving forward

The adapters in `frontend/src/services/real/` are a bridge. As each backend endpoint is rebuilt to match
`frontend/src/contracts` (string ids, `{ bn, en }` text, paisa, `{ code, message }` errors), delete the matching adapter
and point the service at the new endpoint.
