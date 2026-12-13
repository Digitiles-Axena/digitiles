# DigiTiles Backend API

Base URL (local development): `http://localhost:5000`

All request and response bodies are JSON. Send `Content-Type: application/json` on requests with a body.

## Conventions

**Authentication.** Protected routes need this header:

```
Authorization: Bearer <token>
```

The token comes from `POST /api/auth/register` or `POST /api/auth/login` and expires after 7 days. It carries the user's **approved roles at the moment of login**. After an admin approves a role application, the user must **log in again** to get a token that includes the new role.

**Roles:** `CUSTOMER`, `PARTNER`, `PROFESSIONAL`, `LOGISTICS`, `ADMIN`. (Names are a draft until the team confirms them.)

**Errors** always look like this:

```json
{ "error": "Human readable message" }
```

| Status | Meaning |
|---|---|
| 400 | Missing or invalid input |
| 401 | Missing, invalid or expired token, or wrong email/password |
| 403 | Logged in, but the role is not allowed to do this |
| 404 | Record not found |
| 409 | Conflict (duplicate or already processed) |
| 500 | Server error (`"Something went wrong"`; details are in the server log) |

**CORS.** The backend only accepts browser requests from the origin set in `FRONTEND_URL` (default `http://localhost:3000`).

**Rate limits** count per user (logged-in routes) or per IP address (public routes), in memory, so they reset when the
server restarts. Behind a proxy or load balancer, set `TRUST_PROXY` to the number of proxy hops (e.g. `1`); otherwise
every visitor shares the proxy's address. Over the limit: `429`.

## Endpoint summary

| Method | Path | Who |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Logged in |
| POST | `/api/role-applications` | Logged in |
| GET | `/api/role-applications/mine` | Logged in |
| GET | `/api/admin/role-applications` | ADMIN |
| PATCH | `/api/admin/role-applications/:id` | ADMIN |
| POST | `/api/calculator/tiles` | Public |
| GET | `/api/categories` | Public |
| GET | `/api/products` | Public |
| GET | `/api/products/:id` | Public |
| GET | `/api/partner/listings` | PARTNER |
| POST | `/api/partner/listings` | PARTNER |
| PATCH | `/api/partner/listings/:id` | PARTNER |
| DELETE | `/api/partner/listings/:id` | PARTNER |
| POST | `/api/admin/categories` | ADMIN |
| PATCH | `/api/admin/categories/:id` | ADMIN |
| DELETE | `/api/admin/categories/:id` | ADMIN |
| POST | `/api/admin/products` | ADMIN |
| PATCH | `/api/admin/products/:id` | ADMIN |
| DELETE | `/api/admin/products/:id` | ADMIN |
| POST | `/api/visualizer/uploads` | Logged in (`face`: PARTNER or ADMIN) |
| GET | `/api/partner/visualizer-assets` | PARTNER |
| POST | `/api/partner/visualizer-assets` | PARTNER |
| PATCH | `/api/partner/visualizer-assets/:id` | PARTNER |
| GET | `/api/admin/visualizer-assets` | ADMIN |
| POST | `/api/admin/visualizer-assets` | ADMIN |
| PATCH | `/api/admin/visualizer-assets/:id` | ADMIN |
| DELETE | `/api/admin/visualizer-assets/:id` | ADMIN |
| POST | `/api/visualizer/segment` | Logged in |
| POST | `/api/visualizer/depth` | Logged in |
| POST | `/api/visualizer/recommend` | Logged in |
| GET, POST | `/api/designs` | Logged in |
| GET, PATCH, DELETE | `/api/designs/:id` | Owner |
| POST, DELETE | `/api/designs/:id/share` | Owner |
| GET | `/api/shared/designs/:token` | Public (anyone with the link) |
| POST | `/api/visualizer/events` | Public |
| GET | `/api/admin/visualizer/stats` | ADMIN |
| GET | `/api/partner/analytics/visualizer` | PARTNER |
| GET, POST | `/api/cart` | Logged in |
| PATCH, DELETE | `/api/cart/:id` | Logged in (own cart line) |
| GET, POST | `/api/orders` | Logged in |
| GET | `/api/orders/:id` | Logged in (own order) |

---

## Health

### GET /api/health

Response `200`:

```json
{ "status": "ok", "message": "DigiTiles API is running" }
```

---

## Authentication

### POST /api/auth/register

Creates a user with the `CUSTOMER` role.

Request:

```json
{ "username": "testuser", "email": "test@example.com", "password": "password123" }
```

- `password` must be at least 8 characters.
- Email is stored in lowercase.

Response `201`:

```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": 1, "username": "testuser", "email": "test@example.com", "roles": ["CUSTOMER"] }
}
```

Errors: `400` (missing fields, short password), `409` (`Username or email already in use`).

### POST /api/auth/login

Request:

```json
{ "email": "test@example.com", "password": "password123" }
```

Response `200`: same shape as register. `roles` lists the user's **approved** roles.

Errors: `400` (missing fields), `401` (`Invalid email or password`; the same message is used for an unknown email and a wrong password).

### GET /api/auth/me

Needs a token. Response `200`:

```json
{ "id": 1, "username": "testuser", "email": "test@example.com", "roles": ["CUSTOMER", "PARTNER"] }
```

Errors: `401`, `404`.

---

## Role applications

A user can apply for `PARTNER`, `PROFESSIONAL` or `LOGISTICS`. An admin approves or rejects it.

### POST /api/role-applications

Needs a token.

Request:

```json
{ "role": "PARTNER", "note": "We run a showroom in Dhaka" }
```

`note` is optional.

Response `201`:

```json
{ "id": 1, "role": "PARTNER", "status": "PENDING" }
```

Errors: `400` (role not one of the three), `409` (`You already have this role` or `You already have a pending application for this role`).

### GET /api/role-applications/mine

Needs a token. Response `200`:

```json
[
  {
    "id": 1,
    "role": "PARTNER",
    "status": "APPROVED",
    "note": "We run a showroom in Dhaka",
    "appliedAt": "2026-12-06T17:00:00.000Z",
    "reviewedAt": "2026-12-06T17:10:00.000Z"
  }
]
```

### GET /api/admin/role-applications

ADMIN only. Optional query: `?status=PENDING` (default), `APPROVED` or `REJECTED`.

Response `200`:

```json
[
  {
    "id": 1,
    "user": { "id": 1, "username": "testuser", "email": "test@example.com" },
    "role": "PARTNER",
    "status": "PENDING",
    "note": "We run a showroom in Dhaka",
    "appliedAt": "2026-12-06T17:00:00.000Z"
  }
]
```

Errors: `401`, `403`.

### PATCH /api/admin/role-applications/:id

ADMIN only. Request:

```json
{ "decision": "APPROVED" }
```

`decision` is `APPROVED` or `REJECTED`. Approving gives the user the role.

Response `200`:

```json
{ "id": 1, "status": "APPROVED" }
```

Errors: `400`, `404` (`Application not found`), `409` (`Application was already reviewed`).

---

## Tile calculator

### POST /api/calculator/tiles

Public. Works out how many boxes of tile are needed.

Request (give either `areaSqft`, or `lengthFt` and `widthFt`):

```json
{
  "lengthFt": 12,
  "widthFt": 10,
  "sqftPerBox": 15.5,
  "wastagePercent": 10,
  "tilesPerBox": 4
}
```

- `sqftPerBox` is required and must be greater than 0.
- `wastagePercent` is optional, default `10`, allowed range 0 to 50.
- `tilesPerBox` is optional. If given, the response includes `tilesNeeded`.

Response `200`:

```json
{
  "areaSqft": 120,
  "wastagePercent": 10,
  "totalSqftNeeded": 132,
  "boxesNeeded": 9,
  "totalSqftPurchased": 139.5,
  "tilesNeeded": 36
}
```

Errors: `400` with a message such as `sqftPerBox must be a positive number`.

---

## Catalog (public)

No token needed.

### GET /api/categories

Returns all categories, sorted by name. Each category has `id`, `name` and `description`.

```json
[
  { "id": 1, "name": "Floor Tiles", "description": "Tiles for floors, indoor and outdoor" }
]
```

Seeded categories: Floor Tiles, Wall Tiles, Sanitary Ware, Adhesive & Grout.

### GET /api/products

Paged list of products with their dealer listings. All query parameters are optional.

| Param | Description |
|---|---|
| `q` | Searches name, description, brand and SKU (case-insensitive) |
| `category` | Category **name**, for example `Floor Tiles` (not an id) |
| `brand` | Exact brand, case-insensitive |
| `minPrice`, `maxPrice` | Products with at least one dealer listing whose `pricePerBox` is in this range |
| `visualizer` | `1` or `true`: only products the visualizer can show (numeric size, surfaces and an approved texture) |
| `surface` | `floor` or `wall`: only products for that surface. With `visualizer=1`, both must hold. Anything else is a `400` |
| `page` | Default `1` |
| `limit` | Default `20`, maximum `100` |

Example: `/api/products?category=Floor Tiles&minPrice=1000&limit=10`

Response `200`:

```json
{
  "items": [
    {
      "id": 1,
      "categoryId": 1,
      "name": "Urban Cemento Matt Floor Tile",
      "description": null,
      "sku": null,
      "brand": "Akij",
      "size": "600x600mm",
      "finish": "Matt",
      "sqftPerBox": null,
      "imageUrl": null,
      "createdAt": "2026-12-09T02:07:47.124Z",
      "updatedAt": "2026-12-09T02:04:20.769Z",
      "category": {
        "id": 1,
        "name": "Floor Tiles",
        "description": "Tiles for floors, indoor and outdoor"
      },
      "listings": [
        {
          "id": 1,
          "pricePerBox": 1302.5,
          "availability": "IN_STOCK",
          "partner": { "id": 1, "username": "testuser" }
        }
      ],
      "lowestPrice": 1302.5
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 2,
  "totalPages": 1
}
```

Notes:

- `listings` are sorted cheapest first. Each has the dealer's `id` and `username`.
- `lowestPrice` is `null` and `listings` is empty when no dealer has listed the product. Show something like "No price yet" in the UI.
- `sqftPerBox`, `size`, `finish`, `brand`, `sku`, `description` and `imageUrl` can be `null`.
- `availability` is `IN_STOCK` or `OUT_OF_STOCK`.
- Visualizer fields (left out of the example above): `widthMm`, `lengthMm` (whole millimetres), `thicknessMm` (number),
  `colour`, `pattern` (text), `surfaces` (`["floor"]`, `["wall"]` or both) and `styleTags` (list). All can be `null` or
  empty.
- Search by image (frontend `/image-search`) uses `colour` and `pattern` to compare a product that has no approved
  texture: plain words such as `white`, `light grey`, `walnut`, `marble`, `wood`, `plain` (English or Bengali). A
  product with neither a texture nor a recognised colour word cannot be compared, and the page says how many.
  Search by image has no endpoint of its own: the customer's photo stays in the browser.
- `visualizer` is `null` unless the product is ready for the visualizer. When ready it describes the newest approved
  texture:

```json
"visualizer": {
  "assetId": 4,
  "widthMm": 600,
  "lengthMm": 600,
  "thicknessMm": 9,
  "surfaces": ["floor"],
  "finish": "Matt",
  "roughness": null,
  "allowRotation": true,
  "faces": [{ "url": "https://textures.example.com/textures/1/7-….webp", "width": 1024, "height": 1024 }]
}
```

  `faces` are the photographed tile faces (variants of the same design). Each image covers exactly one tile of
  `widthMm` × `lengthMm`, so the visualizer can draw it at true scale.

### GET /api/products/:id

Returns one product in the same shape as an item above, including `category`, `listings` and `lowestPrice`.

Errors: `400` (`Invalid product id`) for a non-numeric id, `404` (`Product not found`).

---

## Dealer listings (PARTNER only)

A dealer lists a product from the catalog with their own price. A dealer can only see and change **their own** listings; another dealer's listing returns `404`.

`availability` is `IN_STOCK` or `OUT_OF_STOCK`.

### GET /api/partner/listings

Response `200`:

```json
[
  {
    "id": 1,
    "productId": 1,
    "pricePerBox": 1302.5,
    "availability": "IN_STOCK",
    "updatedAt": "2026-12-09T03:00:00.000Z",
    "product": {
      "id": 1,
      "name": "Urban Cemento Matt Floor Tile",
      "brand": "Akij",
      "size": "600x600 mm",
      "finish": "Matt",
      "sqftPerBox": 15.5
    }
  }
]
```

### POST /api/partner/listings

Request:

```json
{ "productId": 1, "pricePerBox": 1302.5, "availability": "IN_STOCK" }
```

`availability` is optional (default `IN_STOCK`). `pricePerBox` must be greater than 0.

Response `201`: one listing, same shape as above.

Errors: `400`, `404` (`Product not found`), `409` (`You already listed this product. Update it instead.`).

### PATCH /api/partner/listings/:id

Send `pricePerBox` and/or `availability`:

```json
{ "pricePerBox": 1250, "availability": "OUT_OF_STOCK" }
```

Response `200`: the updated listing. Errors: `400` (nothing to update or bad value), `404`.

### DELETE /api/partner/listings/:id

Response `200`:

```json
{ "id": 1, "deleted": true }
```

---

## Admin: categories and products (ADMIN only)

### POST /api/admin/categories

Request:

```json
{ "name": "Bathroom Accessories", "description": "Racks, holders and fittings" }
```

Response `201`:

```json
{ "id": 5, "name": "Bathroom Accessories", "description": "Racks, holders and fittings" }
```

Errors: `400` (`name is required`), `409` (`A category with this name already exists`).

### PATCH /api/admin/categories/:id

Send `name` and/or `description`. Response `200`: the updated category. Errors: `400`, `404`, `409`.

### DELETE /api/admin/categories/:id

Response `200`: `{ "id": 5, "deleted": true }`.

Errors: `404`, `409` (`Category still has products. Move or delete them first.`).

### POST /api/admin/products

Request:

```json
{
  "name": "Glossy White Wall Tile",
  "categoryId": 2,
  "brand": "RAK",
  "size": "300x600 mm",
  "finish": "Glossy",
  "sqftPerBox": 11.63
}
```

`name` and `categoryId` are required. Optional: `description`, `sku` (must be unique), `brand`, `size`, `finish`, `imageUrl`, `sqftPerBox`,
and the visualizer fields `widthMm`, `lengthMm` (whole mm, 50–3000), `thicknessMm` (0–100), `colour`, `pattern`,
`surfaces` (`floor`, `wall`) and `styleTags` (`modern`, `minimalist`, `luxury`, `contemporary`, `classic`, `industrial`).

Response `201`:

```json
{
  "id": 2,
  "categoryId": 2,
  "name": "Glossy White Wall Tile",
  "description": null,
  "sku": null,
  "brand": "RAK",
  "size": "300x600 mm",
  "finish": "Glossy",
  "sqftPerBox": 11.63,
  "imageUrl": null
}
```

Errors: `400`, `404` (`Category not found`), `409` (`A product with this sku already exists`).

### PATCH /api/admin/products/:id

Send any of the product fields. Send `null` for a text field, `sqftPerBox`, `widthMm`, `lengthMm` or `thicknessMm` to clear it. Response `200`: the updated product. Errors: `400`, `404`, `409`.

### DELETE /api/admin/products/:id

Response `200`: `{ "id": 2, "deleted": true }`. Deleting a product also deletes its dealer listings.

Errors: `404`.

---

## Visualizer textures

A **texture** (visualizer asset) is a set of 1–8 images of one product's tile face, with the tile's size in mm and the
surfaces it suits. Partners add textures for products they list; an admin approves or rejects them. Admins can also add
textures directly (approved at once). Only approved textures are shown to customers, through the product's
`visualizer` field.

Images go straight from the browser to Cloudflare R2 (public texture bucket); the API only hands out upload links.
Backend environment: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`,
`R2_PUBLIC_BASE_URL` (see `backend/.env.example`). Without them, uploads and new textures answer `503`
(`Image uploads are not available right now`) and the rest of the API works as before.

Statuses: `DRAFT` (reserved), `PENDING`, `APPROVED`, `REJECTED`. Sources: `CATALOGUE_CROP`, `MANUFACTURER`, `PHOTO`.

### POST /api/visualizer/uploads

`kind` is `face` (a tile texture), `room` (a saved design's room photo) or `thumb` (a saved design's rendered
picture). Faces: PARTNER (for a product they list) or ADMIN. Rooms and thumbnails: any logged-in user, see
[Saved designs](#saved-designs). Limited to 120 per hour per user (`429` after that).

Request:

```json
{ "kind": "face", "productId": 1, "contentType": "image/webp", "bytes": 182344 }
```

`contentType` is `image/webp` or `image/jpeg`; `bytes` is at most 3 MB.

Response `201`:

```json
{
  "key": "textures/1/7-1b9d….webp",
  "uploadUrl": "https://….r2.cloudflarestorage.com/…",
  "publicUrl": "https://textures.example.com/textures/1/7-1b9d….webp",
  "expiresIn": 300,
  "headers": { "Content-Type": "image/webp" }
}
```

Then `PUT` the image bytes to `uploadUrl` within 5 minutes, with exactly the given `headers` and the declared size.
The R2 texture bucket needs a CORS rule that allows `PUT` (uploads) and `GET` (the visualizer reads the images into WebGL) from the frontend origin.

Errors: `400`, `403` (not a partner/admin, or the partner does not list the product), `404` (`Product not found`),
`429`, `503`.

### Texture shape

Every texture endpoint returns textures in this shape (lists return an array of them):

```json
{
  "id": 4,
  "productId": 1,
  "status": "PENDING",
  "source": "CATALOGUE_CROP",
  "sourceRef": "probity-2024 p.112",
  "widthMm": 600,
  "lengthMm": 600,
  "surfaces": ["floor"],
  "finish": "Matt",
  "roughness": null,
  "allowRotation": true,
  "faces": [
    { "index": 0, "key": "textures/1/7-1b9d….webp", "url": "https://textures.example.com/textures/1/7-1b9d….webp", "width": 1024, "height": 1024 }
  ],
  "reviewNote": null,
  "reviewedAt": null,
  "createdAt": "2026-12-13T09:00:00.000Z",
  "updatedAt": "2026-12-13T09:00:00.000Z",
  "product": { "id": 1, "name": "Urban Cemento Matt Floor Tile", "brand": "Akij", "size": "600x600mm", "finish": "Matt", "widthMm": null, "lengthMm": null },
  "uploader": { "id": 7, "username": "testuser" }
}
```

### Texture body (create and edit)

| Field | Rule |
|---|---|
| `productId` | Required on create |
| `source` | Required on create: `CATALOGUE_CROP`, `MANUFACTURER` or `PHOTO` |
| `sourceRef` | Optional text, up to 200 characters (for example catalogue and page) |
| `widthMm`, `lengthMm` | Required on create: whole mm, 50–3000 |
| `surfaces` | Required on create: non-empty list of `floor`, `wall` |
| `finish` | Optional text, up to 60 characters |
| `allowRotation` | Optional boolean (default `true`): whether the visualizer may rotate faces for a random look |
| `faces` | Required on create: 1–8 of `{ "key", "width", "height" }`. `key` comes from `POST /api/visualizer/uploads` (a partner can only use their own uploads); width and height are 64–4096 px |

Each face's width:height must match `widthMm`:`lengthMm` (either way round) within 2%, and every image must really be in
R2 (WebP or JPEG, at most 3 MB). Otherwise `400` with the reason.

### GET /api/partner/visualizer-assets

PARTNER. The partner's own textures, newest first. Optional `?productId=1`.

### POST /api/partner/visualizer-assets

PARTNER. Creates a texture with status `PENDING`. Response `201`. Errors: `400`, `403` (`You can only add textures for
products you list`), `404`, `503`.

### PATCH /api/partner/visualizer-assets/:id

PARTNER. Changes the partner's own `PENDING` or `REJECTED` texture: send any fields of the body above. Saving sends it
back to `PENDING` and clears the review note. When `faces` are sent they replace the old ones, and replaced images are
deleted from R2. Changing the size without new faces is refused if the current images no longer fit.

Errors: `400`, `404` (`Texture not found`, also for another partner's texture), `409` (approved textures cannot be
changed: add a new one), `503`.

### GET /api/admin/visualizer-assets

ADMIN. Query: `status`, `productId`, `page` (default 1), `limit` (default 50, maximum 100). With `status=PENDING` the
oldest come first; otherwise the most recently changed.

Response `200`: `{ "items": [texture, …], "page": 1, "limit": 50, "total": 3, "totalPages": 1 }`.

### POST /api/admin/visualizer-assets

ADMIN. Same body as the partner create, plus optional `status`: `APPROVED` (default) or `PENDING`. An admin may use any
upload of the product. Approving works as below.

### PATCH /api/admin/visualizer-assets/:id

ADMIN. Review a texture:

```json
{ "status": "REJECTED", "reviewNote": "The image is cropped too tight; the grout edge is missing." }
```

`status` is `APPROVED` or `REJECTED`. `reviewNote` (up to 500 characters) is required when rejecting.

Approving fills the product's empty `widthMm`/`lengthMm`, `surfaces` and `finish` from the texture. It is refused with
`409` when the product already has a different size (the texture would show at the wrong scale): fix the product or the
texture first.

Errors: `400`, `404`, `409`.

### DELETE /api/admin/visualizer-assets/:id

ADMIN. Deletes the texture and its images in R2. Response `200`: `{ "id": 4, "deleted": true }`. Errors: `404`.

---

## Visualizer surface detection

### POST /api/visualizer/segment

Logged in (any role). Limited to 20 per hour per user (`429` after that). The fallback for phones that cannot run
surface detection themselves: the same model as the browser (SAM 2.1 tiny), on the server's CPU. Off unless the
backend has `SEGMENT_FALLBACK=on` (see `backend/.env.example`); the model (~61 MB) is downloaded into
`SEGMENT_CACHE_DIR` on first use. One photo is processed at a time (about 2–3 s and up to ~0.8 GB of memory) and at
most three wait; the photo is decoded in memory and never stored.

Request: the photo as the raw body, with `Content-Type` `image/jpeg`, `image/png` or `image/webp`, at most 2 MB and
2048 px on each side. Prompt sets in the query:

```
POST /api/visualizer/segment?prompts=[[[0.2,0.92,1],[0.5,0.8,1]],[[0.5,0.15,1],[0.5,0.92,0]]]
```

1–8 sets of 1–16 points `[x, y, label]`: x and y are fractions of the photo (0 to 1), label `1` includes the point's
area and `0` excludes it.

Response `200`:

```json
{
  "width": 1024,
  "height": 561,
  "sets": [{ "candidates": [{ "rle": [0, 12, 5, 1007], "score": 0.99, "stability": 0.97 }] }]
}
```

One entry per prompt set, each with up to three candidate masks at the photo's size. `rle` is the mask as alternating
run lengths of 0 and 1 pixels, row by row from the top-left, starting with a run of 0s (possibly empty). `score` is
the model's own estimate; `stability` is the share of confident pixels among likely ones (higher is cleaner). The
client chooses the mask.

Errors: `400` (no body, unreadable photo, bad `prompts`), `401`, `413` (over 2 MB), `415` (other content type), `429`,
`500` (the model failed), `503` (fallback off, or busy: retry after the `Retry-After` seconds).

### POST /api/visualizer/depth

Logged in (any role). Limited to 20 per hour per user (`429` after that). The fallback for the room measuring step
that follows detection in photo mode: the room's relative depth from Depth Anything V2 Small (Apache-2.0, ~27 MB,
downloaded into `SEGMENT_CACHE_DIR` on first use). On with `SEGMENT_FALLBACK=on`; it shares the detection queue (one
photo at a time, at most three waiting), and the photo is decoded in memory and never stored. Measured on a desktop
CPU: about 1 s per photo and ~170 MB of memory once the model is loaded.

Request: the photo as the raw body, with the same types and limits as `/api/visualizer/segment` (no query).

Response `200`:

```json
{ "width": 143, "height": 192, "data": "AAD//w…" }
```

Relative inverse depth (larger = nearer; no unit, any scale) averaged down to at most 192 px on the long side. `data`
is base64 of `width × height` 16-bit little-endian values, row by row from the top-left, spread from 0 (the farthest
point) to 65535 (the nearest). The browser fits the floor, walls and ceiling to it as planes (see
`frontend/src/domain/room-layout.ts`).

Errors: `400` (no body, unreadable photo), `401`, `413`, `415`, `429`, `500` (the model failed), `503` (fallback
off, or busy: retry after the `Retry-After` seconds).

---

## Visualizer suggestions

### POST /api/visualizer/recommend

Logged in (any role). Limited to 20 per hour per user (`429` with `Retry-After` after that). Suggests floor and wall
tiles from the catalogue for a room. With `GEMINI_API_KEY` and `GEMINI_MODEL` set, Gemini picks from at most 40
candidate products chosen by the server, and every product it names is checked against them; otherwise, or when the
AI fails, is slow (10 s) or answers nothing usable, ranked rules answer. Only the request and catalogue data are sent
to Gemini; e-mail addresses and phone numbers are removed from `text` first. AI answers are cached for 24 hours.

Candidates are floor and wall products with an approved texture or a readable size (`size` such as `600x600`), in a
category whose name contains "tile" (floor/wall from the name) unless the texture or `surfaces` say otherwise. With
`RECOMMEND_TEXTURES_ONLY=true` only products with an approved texture are used.

Request:

```json
{
  "roomType": "bathroom",
  "style": "luxury",
  "budgetTaka": 60000,
  "areaSqft": { "floor": 48, "wall": 160 },
  "colours": ["white", "grey"],
  "surfaces": ["floor", "wall"],
  "text": "light grey marble floor, white walls",
  "alternatives": 3,
  "locale": "en"
}
```

| Field | Rules |
|---|---|
| `roomType` | `bathroom`, `kitchen`, `living`, `bedroom`, `balcony`, `office` |
| `style` | `null` or `modern`, `minimalist`, `luxury`, `contemporary`, `classic`, `industrial` (matched against product `styleTags`) |
| `budgetTaka` | optional, `null` or a positive number: total for all requested surfaces |
| `areaSqft` | optional, `floor` and `wall` in sq.ft: used for the budget and `estimatedCostTaka` |
| `colours` | optional list of `white`, `cream`, `beige`, `grey`, `black`, `brown`, `blue`, `green` |
| `surfaces` | `["floor"]`, `["wall"]` or both |
| `text` | optional, at most 300 characters |
| `alternatives` | 1–3, default 1 |
| `locale` | `en` (default) or `bn`: the language of `reason` |

Response `200`:

```json
{
  "source": "ai",
  "designs": [
    {
      "items": [
        { "surface": "floor", "productId": 42, "reason": "Light grey marble look, fits the luxury style." },
        { "surface": "wall", "productId": 57, "reason": "Plain white keeps the room bright." }
      ],
      "estimatedCostTaka": 54800
    }
  ]
}
```

`source` is `"ai"` or `"rules"` (the frontend labels them "AI suggestion" and "Suggested by filters"). Each design has
one item per requested surface, in the order floor, wall. `estimatedCostTaka` is boxes (area × 1.1 ÷ sq.ft per box,
rounded up) × the lowest listing price or the reference price, summed; `null` when an area, the coverage or the price
is unknown. `designs` is empty when no product matches (for example, a budget below every product).

Errors: `400` (invalid field, with the reason), `401`, `429`, `500`.

---

## Saved designs

A customer's visualizer designs: a 3D room (`ROOM3D`) or tiles on their own room photo (`PHOTO`). Images live in the
private R2 bucket (`R2_PRIVATE_BUCKET`, plus the R2 credentials); without it, saving answers `503` (`Saving designs is
not available right now`). The private bucket needs a CORS rule that allows `PUT` and `GET` from the frontend origin
(the browser uploads the images and reads the room photo back to reopen a design).

### Images

`POST /api/visualizer/uploads` with `{ "kind": "room" | "thumb", "contentType": "image/jpeg" | "image/webp",
"bytes": n }` (at most 5 MB) answers `201` with `{ key, uploadUrl, publicUrl: null, expiresIn: 300, headers }`; `PUT`
the image to `uploadUrl` with those headers. Keys are `rooms/<folder>/<uuid>.jpg` and `thumbs/<folder>/<uuid>.jpg`,
where `<folder>` is a keyed hash of the user id (so a shared picture's link does not reveal who shared it). A design
may only use the user's own uploads, and they must exist in R2 when the design is saved.

### Design shape

```json
{
  "id": 12,
  "title": "Main bathroom",
  "mode": "PHOTO",
  "roomType": "bathroom",
  "style": null,
  "room": { "type": "bathroom", "lengthMm": 2400, "widthMm": 1800, "heightMm": 2700, "openings": [], "lighting": "daylight" },
  "camera": {
    "focal35": 26, "lens": "exif",
    "quad": [[412, 610], [1190, 604], [1502, 1100], [96, 1112]],
    "scale": { "edge": "back", "mm": 2400 },
    "bases": {}, "outlines": {}, "masks": { "floor": { "width": 1024, "height": 768, "rle": [0, 412, 88] } }, "prompts": {}
  },
  "surfaces": [
    {
      "id": "floor", "productId": 42, "pattern": "straight", "orientation": 0, "groutMm": 2, "groutColour": "#9EA3A9",
      "offsetU": 0, "offsetV": 0, "randomRotation": true, "tiledHeightMm": null, "paint": "#F2EFE9",
      "boxes": 14, "areaM2": 4.32
    }
  ],
  "photo": { "url": "https://…r2.cloudflarestorage.com/…?X-Amz-…", "width": 1600, "height": 1200 },
  "thumbUrl": "https://…r2.cloudflarestorage.com/…?X-Amz-…",
  "shareUrl": null,
  "sharedAt": null,
  "createdAt": "2026-12-13T09:00:00.000Z",
  "updatedAt": "2026-12-13T09:00:00.000Z"
}
```

- `mode`: `PHOTO`, `ROOM3D` or `AR_SNAPSHOT`. `AR_SNAPSHOT` is a live AR picture saved as a photo design (the camera
  image as the photo, with marks solved from the AR tracking); it is validated and stored exactly like `PHOTO`.
  `camera` and `photo` are only for those two (photo pixels; `masks` are the detected areas as alternating run
  lengths, as from `/api/visualizer/segment`).
- `surfaces`: 1–12, each surface id once (`floor`, `wall-0` … `wall-3`), at least one with a product; every
  `productId` must exist. `boxes` and `areaM2` are the quantities the customer saw when saving (with wastage); they
  are shown on the share page and used to prefill quotation requests.
- `photo.url` and `thumbUrl` are signed links valid for 10 minutes; ask again for fresh ones.

### Endpoints

- `GET /api/designs`: the user's designs, newest first:
  `[{ id, title, mode, roomType, thumbUrl, products: [{ productId, surface, boxes }], shareUrl, createdAt, updatedAt }]`.
- `POST /api/designs`: body `{ title, mode, roomType, room, surfaces, thumbKey }`, plus `camera`, `photoKey`,
  `photoW`, `photoH` for `PHOTO` and `AR_SNAPSHOT`. `201` with the design. At most 100 designs per user (`409`), 60 saves per hour.
  The body may be up to 1 MB (the masks).
- `GET /api/designs/:id`: the design.
- `PATCH /api/designs/:id`: any of `title`, `roomType`, `room`, `surfaces`, `camera`, `thumbKey`. `mode` and the
  photo cannot change (`400`). A new `thumbKey` deletes the old picture.
- `DELETE /api/designs/:id`: deletes the design, its photo and its picture. `{ "id": 12, "deleted": true }`.
- `POST /api/designs/:id/share`: `{ "shareUrl": "/visualizer/d/<token>", "sharedAt": "…" }`. The token is 128 random
  bits; sharing again returns the same link until it is revoked.
- `DELETE /api/designs/:id/share`: `{ "shareUrl": null }`. The old link answers `404` at once.
- `GET /api/shared/designs/:token`: public. Only the rendered picture and the products, never the room photo, the
  photo marks or the owner:
  `{ title, mode, roomType, imageUrl, products: [{ id, name, brand, size, imageUrl, surfaces, quantityBoxes }], sharedAt }`.
  Sent with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`.

Errors: `400` (validation, with the reason), `401`, `404` (not found or not the owner's), `409`, `413` (body over
1 MB), `429`, `503`.

---

## Visualizer activity

Anonymous counts of what customers do in the visualizer, for the admin and partner statistics pages. Events carry no
user id: only a random id per browser tab (`sessionHash`), created in the browser. The frontend sends nothing when
`NEXT_PUBLIC_VIZ_ANALYTICS=off`, or when the browser has Do Not Track or Global Privacy Control turned on, and sends each
event type once per product and tab.

| Type | When |
|---|---|
| `TRY` | A product is put on a surface (3D room, photo, live AR). Products the page picks by itself are not counted |
| `SAVE` | A design with the product is saved |
| `SHARE` | A share link for a design with the product is created |
| `RFQ` | The customer opens a prefilled quotation request |
| `CART` | The product is added to the cart from a design |

### POST /api/visualizer/events

Public. The browser sends it as `text/plain` (no CORS preflight, and it still arrives while the page closes);
`application/json` works too. Body up to 16 KB:

```json
{ "sessionHash": "q2W9xY7r_kLm3NpZ4tUv8A", "events": [{ "type": "TRY", "productId": 42 }, { "type": "SAVE", "productId": 42 }] }
```

- `sessionHash`: 16–64 letters, digits, `-` or `_`.
- `events`: 1–50; `type` as in the table above; `productId` a product id or `null`. Repeats within one body are
  counted once, and an unknown product id is stored as `null` (it still counts in the totals).

Response `204` (no body). Errors: `400` (with the reason), `429` (more than 60 bodies per hour from one address), `500`.

### GET /api/admin/visualizer/stats

ADMIN. Query `from` and `to` as `YYYY-MM-DD` (inclusive, UTC days). Default: the last 30 days; at most 366 days.

```json
{
  "from": "2026-11-14T00:00:00.000Z",
  "to": "2026-12-13T23:59:59.999Z",
  "totals": { "try": 412, "save": 61, "share": 9, "rfq": 23, "cart": 17 },
  "products": [{ "productId": 42, "name": "Alpine White 60×60", "brand": "RAK", "try": 88, "save": 14, "share": 2, "rfq": 6, "cart": 4 }],
  "sessions": 240,
  "convertingSessions": 31,
  "catalogue": { "readyProducts": 37, "pendingAssets": 3 }
}
```

- `products`: the 20 most tried products (ties: more quotations and cart adds first).
- `sessions`: browser tabs with at least one event; `convertingSessions`: those with a quotation or cart event.
- `catalogue.readyProducts`: products the visualizer can show (sizes, surfaces and an approved texture);
  `pendingAssets`: textures waiting for review.

Errors: `400` (bad dates or range), `401`, `403`, `500`.

### GET /api/partner/analytics/visualizer

PARTNER. Same query. Only the products the partner lists, and only `try`, `save`, `rfq` and `cart` (no shares, no
sessions, nothing about customers):

```json
{
  "from": "…", "to": "…",
  "totals": { "try": 51, "save": 7, "rfq": 3, "cart": 2 },
  "products": [{ "productId": 42, "name": "Alpine White 60×60", "brand": "RAK", "try": 20, "save": 3, "rfq": 1, "cart": 1 }],
  "listedProducts": 12
}
```

Errors: `400`, `401`, `403`, `500`.

---

## Cart and orders

Logged in. The cart holds dealer listings (`PartnerProduct`); checkout is cash on delivery and empties the cart.

- `GET /api/cart`: `{ items: [{ id, listingId, quantityBoxes, pricePerBox, lineTotal, stockBoxes, availability,
  problem, product: { id, name, brand, size, sqftPerBox, imageUrl }, dealer: { id, username } }], totalBoxes,
  totalAmount, hasProblems }`. `problem` is `null`, `"Out of stock"` or `"Only n boxes left"`.
- `POST /api/cart`: `{ listingId, quantityBoxes }` (adds to an existing line). `201` with the cart. `409` when out of
  stock or over the stock; `400` for your own listing.
- `PATCH /api/cart/:id`: `{ quantityBoxes }`. `DELETE /api/cart/:id`. Both answer with the cart.
- `POST /api/orders`: `{ deliveryAddress, phone, note? }`. Stock is taken atomically; `409` when a line no longer has
  enough stock. `201` with `{ id, status, paymentMethod: "COD", totalAmount, deliveryAddress, phone, note, createdAt,
  items: [{ id, productName, quantityBoxes, pricePerBox, lineTotal, partnerId }] }`.
- `GET /api/orders`, `GET /api/orders/:id`: the user's orders in the same shape.

The frontend uses these when `cart` is in `NEXT_PUBLIC_REAL_AREAS` (opt-in). It adds the cheapest in-stock listing of
a product; cancelling an order and reporting a problem are not in the backend yet.

---

## Notes for the frontend

- Store the token after login or register, and send it as a Bearer header.
- Show the user's roles from `user.roles` to decide which dashboard to display, but remember the backend enforces permissions. Hiding a button is not security.
- After an admin approves a role application, ask the user to log in again to get the new role in their token.
- All money values (`pricePerBox`, `lowestPrice`) and `sqftPerBox` are returned as JSON numbers, with up to two decimals.
- A product with no dealer listing has `lowestPrice: null`. Handle it in the UI.
