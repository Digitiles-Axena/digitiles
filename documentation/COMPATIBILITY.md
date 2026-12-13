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
| `NEXT_PUBLIC_REAL_AREAS` | `auth,catalog` | Optional. Areas that use the backend. Default: all areas below **except `visualizer`**, which must be named. |
| `NEXT_PUBLIC_TEXTURE_BASE_URL` | `https://textures.example.com` | Only with `visualizer`. Public URL of the R2 texture bucket (same as the backend's `R2_PUBLIC_BASE_URL`). Added to the `img-src`/`connect-src` security headers. |
| `NEXT_PUBLIC_VIZ_ANALYTICS` | `off` | Optional. `off` stops the anonymous visualizer activity events (default on). |
| `NEXT_PUBLIC_R2_UPLOAD_ORIGIN` | `https://<account>.r2.cloudflarestorage.com` | Only with `visualizer`. Where the browser uploads images (presigned URLs). Added to `connect-src`. |

Backend side: `FRONTEND_URL` must contain the frontend's exact origin. Several origins can be given, separated by commas
(`http://localhost:3000,https://your-site.workers.dev`). The deployed frontend needs a public **HTTPS** backend
(a deployed site cannot call `http://localhost:5000`). Behind a proxy or load balancer, set the backend's `TRUST_PROXY`
(e.g. `1`) so per-address rate limits see the visitor's address.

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
| `catalog` | visualizer page (`/visualizer`) | `GET /api/products?category=…` | The 3D room lists floor-tile and wall-tile products (first 48 of each). A product with an approved texture shows its real faces; any other product with a parsable size is drawn as a labelled illustration. A `?product=` id not in those lists is loaded through the product detail (its card). |
| `catalog` | visualizer photo mode (`/visualizer?mode=photo`) | same product lists as the 3D room | Works the same with mock or live products. The room photo is processed in the browser only and is not uploaded in this version. "Find floor and walls" runs the detection model in the browser (downloaded from huggingface.co and cdn.jsdelivr.net, both allowed in the security headers). |
| `visualizer` + `auth` | photo mode, "Try on our server" | `POST /api/visualizer/segment` | Offered only when detection fails on the device, and only to signed-in users. Sends the photo (1024 px JPEG) as the request body; the backend keeps nothing. Needs `SEGMENT_FALLBACK=on` on the backend; otherwise, and in mock mode, the page says server detection is not available and the customer places the corners by hand. |
| `visualizer` + `auth` | photo mode, room measuring after "Try on our server" | `POST /api/visualizer/depth` | When detection ran on the server, the room's depth is measured there too (same photo, same rules; nothing kept). On the device it runs in the browser instead (Depth Anything V2 Small, ~27 MB the first time, from the detection model's host). If it fails or finds no walls, the floor corners from detection are kept and the page says so; in mock mode the server answers that it is not available. |
| `catalog` | product `visualizer` field | `GET /api/products`, `GET /api/products/:id` | `visualizer` (size in mm, surfaces, approved texture images) is mapped onto product cards and details; `null` means not ready for the visualizer. |
| `visualizer` + `auth` + `catalog` | admin "Tile textures" page, partner product textures | `POST /api/visualizer/uploads`, `/api/admin/visualizer-assets`, `/api/partner/visualizer-assets` | Opt-in. Turn it on together with `catalog`, because textures belong to backend product ids (the admin page warns when only one of them is live). Needs the visualizer migration and R2 settings on the backend, and a CORS rule on the R2 texture bucket allowing `PUT` (uploads) and `GET` (the 3D room reads the images) from the frontend origin. Images are cropped and encoded in the browser, then uploaded straight to R2. Partners open textures from the "Textures" button on their live listings. |
| `visualizer` + `auth` | save, share, compare designs (`/visualizer`, `/account/designs`, `/visualizer/d/<token>`) | `POST /api/visualizer/uploads` (`room`, `thumb`), `/api/designs`, `/api/shared/designs/:token` | Opt-in with `visualizer`. Needs the backend's private R2 bucket (`R2_PRIVATE_BUCKET`, with a CORS rule allowing `PUT` and `GET` from the frontend origin); without it saving answers "not available right now". Photos and pictures are uploaded straight to R2 and read through 10-minute signed links. Frontend modes `photo`, `room3d` and `ar` map to `PHOTO`, `ROOM3D` and `AR_SNAPSHOT` |
| `cart` (opt-in, with `catalog`) | cart, cash-on-delivery checkout, order list; "Add all tiles to cart" | `/api/cart`, `/api/orders` | See api.md, "Cart and orders". Cancel and report-an-issue are not in the backend and answer "not available yet". Without `cart`, real products cannot go in the mock cart |
| `visualizer` + `auth` + `catalog` | tile suggestions (3D room and photo mode, "Tile suggestions") | `POST /api/visualizer/recommend` | Opt-in with `visualizer`; signed-in users. Product ids in the answer are backend ids, so turn it on together with `catalog`. Taka on the backend, paisa in the frontend (mapped). Uses Gemini when the backend has `GEMINI_API_KEY` and `GEMINI_MODEL`, otherwise ranked rules; the label says which. In mock mode the rules always answer |
| `visualizer` | visualizer activity (try, save, share, quotation, cart) | `POST /api/visualizer/events` | Public, no token. Sent as `text/plain` with `keepalive` (no CORS preflight, still sent while the page closes), batched every 3 seconds. Numeric backend product ids are sent; a mock product's id is sent as `null`. No user id: a random id per tab. Nothing is sent with `NEXT_PUBLIC_VIZ_ANALYTICS=off`, Do Not Track or Global Privacy Control. Without `visualizer`, events go to the mock API |
| `visualizer` + `auth` | admin "Visualizer activity" (`/admin/visualizer-stats`), partner "Visualizer activity" (`/partner/analytics/visualizer`) | `GET /api/admin/visualizer/stats`, `GET /api/partner/analytics/visualizer` | Last 7, 30 or 90 days. Partners see only the products they list, without shares or sessions. Product ids come back as numbers and are mapped to strings. Mock mode shows seeded demo activity |
| `catalog` | "View in your room" on product pages, "View in room" on product cards | none (links) | Shown for products with a visualizer texture, and on product pages also for floor and wall tiles with a parsable size (drawn as a labelled illustration). Links to `/visualizer?product=<id>` (3D room or `&mode=photo`) and, on devices with live AR, `/visualizer/ar?product=<id>` |
| none (device feature) | live AR (`/visualizer/ar`) | none while viewing; saving a picture uses the designs row above | WebXR in the browser only (Android Chrome with ARCore). `NEXT_PUBLIC_ENABLE_LIVE_AR=false` switches it off. Works the same with mock or live products |
| `catalog` | search by image (`/image-search`) | `GET /api/products?category=…` (floor and wall tiles, first 100 each); texture images from the R2 texture bucket | No endpoint of its own: the customer's photo is measured and compared in the browser and never uploaded. Each product is compared by its approved texture (downloaded, best 24 per search), otherwise by its `colour` and `pattern` words (live) or its swatch (mock). Results are "tiles that look similar" by colour and pattern, never an identification. Products without either are counted and not shown. Product photos (`imageUrl`) are not used: they are not allowed by the security headers and are often room scenes |
| `calculator` | tile calculator | `POST /api/calculator/tiles` | Sends net area (after deductions), coverage per box, wastage %, pieces per box. Public, no token. |
| `calculator` + `auth` | tile calculator, "AI installation advice" | `POST /api/calculator/advice` | Shown only when both areas are live (it needs the backend token). Asked on a button press: room type, surface, language and the same numbers as above. Signed-out users get a sign-in link. 429 (10 per hour per user) shows a "try again later" message; `advice: null` (Gemini not configured or failing) shows "not available right now". Backend needs `GEMINI_API_KEY` and `GEMINI_MODEL` (e.g. `gemini-3.5-flash-lite`; new keys cannot use 2.5 models). The reason for a failed request is printed in the backend log. |

Roles: `CUSTOMER`/`PARTNER`/`PROFESSIONAL`/`ADMIN` map to lower-case workspaces; `LOGISTICS` maps to a partner with
subtype `transport`. After an admin approves a role, the user must log in again (the role is in the token).

## Known gaps with the live backend

- **Not in the backend yet** (stay on mocks): RFQs, quotations, bookings, projects, professional dashboard,
  notifications, uploads (other than tile textures and design images), reviews, partner directory/storefront, CMS, AI
  assistant (`/assistant`), admin stats (other than visualizer activity)/moderation/audit. Cart, checkout and orders are live only with the opt-in
  `cart` area; saved designs only with the opt-in `visualizer` area.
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
