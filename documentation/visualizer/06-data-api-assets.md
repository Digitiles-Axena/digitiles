# 6. Database, API and product assets

## Database changes

One Prisma migration in M1, with additions only. No existing column changes meaning, and existing queries keep working.

### `Product`: new optional columns

```prisma
model Product {
  // existing fields unchanged …
  widthMm      Int?      @map("width_mm")
  lengthMm     Int?      @map("length_mm")
  thicknessMm  Decimal?  @map("thickness_mm") @db.Decimal(5, 2)
  colour       String?
  pattern      String?                         // marble, wood, stone, concrete, plain, terrazzo, mosaic …
  surfaces     String[]  @default([])          // "floor", "wall"
  styleTags    String[]  @default([]) @map("style_tags") // modern, minimalist, luxury, contemporary, classic, industrial

  visualizerAssets VisualizerAsset[]
}
```

`size` (free text) stays for display and backwards compatibility. Admin forms parse it into `widthMm`/`lengthMm`
as a suggestion that the admin confirms.

### New models

```prisma
enum AssetStatus  { DRAFT PENDING APPROVED REJECTED }
enum AssetSource  { CATALOGUE_CROP MANUFACTURER PHOTO }
enum DesignMode   { PHOTO ROOM3D AR_SNAPSHOT }
enum VizEventType { TRY SAVE SHARE RFQ CART }

model VisualizerAsset {
  id            Int         @id @default(autoincrement())
  productId     Int         @map("product_id")
  status        AssetStatus @default(DRAFT)
  source        AssetSource
  sourceRef     String?     @map("source_ref")      // e.g. "probity/600x600-statuario-with-logo/p-005"
  widthMm       Int         @map("width_mm")        // tile size the faces were cropped for
  lengthMm      Int         @map("length_mm")
  surfaces      String[]    @default([])
  finish        String?                              // override of product finish for rendering
  roughness     Decimal?    @db.Decimal(3, 2)        // optional manual override, 0–1
  allowRotation Boolean     @default(true) @map("allow_rotation")
  uploadedById  Int         @map("uploaded_by_id")
  reviewedById  Int?        @map("reviewed_by_id")
  reviewNote    String?     @map("review_note")
  reviewedAt    DateTime?   @map("reviewed_at")
  createdAt     DateTime    @default(now()) @map("created_at")
  updatedAt     DateTime    @updatedAt @map("updated_at")

  product  Product          @relation(fields: [productId], references: [id], onDelete: Cascade)
  faces    VisualizerFace[]
  uploader User             @relation("AssetUploader", fields: [uploadedById], references: [id])
  reviewer User?            @relation("AssetReviewer", fields: [reviewedById], references: [id])

  @@index([productId, status])
  @@index([status])
  @@map("visualizer_assets")
}

model VisualizerFace {
  id       Int    @id @default(autoincrement())
  assetId  Int    @map("asset_id")
  index    Int                         // 0..n-1, order of random faces
  r2Key    String @map("r2_key")       // textures/<productId>/<uploaderId>-<uuid>.webp
  width    Int
  height   Int

  asset VisualizerAsset @relation(fields: [assetId], references: [id], onDelete: Cascade)

  @@unique([assetId, index])
  @@map("visualizer_faces")
}

model Design {
  id         Int        @id @default(autoincrement())
  userId     Int        @map("user_id")
  title      String
  mode       DesignMode
  roomType   String     @map("room_type")
  style      String?
  photoKey   String?    @map("photo_key")
  photoW     Int?       @map("photo_w")
  photoH     Int?       @map("photo_h")
  camera     Json?                      // photo/AR camera solve
  room       Json?                      // 3D: dimensions, openings, fixtures, lighting
  surfaces   Json                       // see "Surface object" below
  thumbKey   String?    @map("thumb_key")
  shareToken String?    @unique @map("share_token")
  sharedAt   DateTime?  @map("shared_at")
  createdAt  DateTime   @default(now()) @map("created_at")
  updatedAt  DateTime   @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("designs")
}

model VisualizerEvent {
  id          Int          @id @default(autoincrement())
  type        VizEventType
  productId   Int?         @map("product_id")
  sessionHash String       @map("session_hash")  // random per browser session, not linked to a user
  createdAt   DateTime     @default(now()) @map("created_at")

  @@index([productId, type, createdAt])
  @@map("visualizer_events")
}
```

`User` gets the matching relations (`designs`, `uploadedAssets`, `reviewedAssets`). A product is
**visualizer-ready** when it has `widthMm`, `lengthMm`, at least one surface and an `APPROVED` asset with at least
one face. If several approved assets exist, the newest is used.

### Surface object (inside `Design.surfaces`)

```json
{
  "id": "floor",
  "kind": "floor",
  "polygon": [[0.12, 0.61], [0.88, 0.60], [0.97, 0.98], [0.03, 0.99]],
  "maskKey": null,
  "productId": 42,
  "pattern": "brick_half",
  "rotationDeg": 0,
  "groutColour": "#9EA3A9",
  "groutMm": 2,
  "offsetMm": [0, 0],
  "paint": null
}
```

Polygons use image-relative coordinates (0–1) in photo designs and room coordinates in 3D designs. The controller
validates the shape, the ranges, at most 12 surfaces, and that every `productId` exists.

## API specification

Conventions follow `documentation/api.md`: JSON bodies, `Authorization: Bearer <token>`, errors as
`{ "error": "…" }`, money in taka as numbers.

### Summary

| Method | Path | Who |
|---|---|---|
| GET | `/api/products?visualizer=1` | Public |
| GET | `/api/products/:id` (adds `visualizer` field) | Public |
| POST | `/api/visualizer/uploads` | Signed in |
| POST | `/api/visualizer/segment` | Signed in, 20/hour |
| POST | `/api/visualizer/recommend` | Signed in, 20/hour |
| POST | `/api/visualizer/events` | Public, per-IP limit |
| GET, POST | `/api/designs` | Signed in |
| GET, PATCH, DELETE | `/api/designs/:id` | Owner |
| POST, DELETE | `/api/designs/:id/share` | Owner |
| GET | `/api/shared/designs/:token` | Public |
| GET, POST | `/api/partner/visualizer-assets` | `PARTNER` |
| PATCH | `/api/partner/visualizer-assets/:id` | `PARTNER` (own, pending or rejected) |
| GET, POST | `/api/admin/visualizer-assets` | `ADMIN` |
| PATCH, DELETE | `/api/admin/visualizer-assets/:id` | `ADMIN` |
| GET | `/api/admin/visualizer/stats` | `ADMIN` |
| GET | `/api/partner/analytics/visualizer` | `PARTNER` |

### `GET /api/products?visualizer=1`

Same response as today's product list, filtered to visualizer-ready products, and every item carries:

```json
"visualizer": {
  "assetId": 4,
  "widthMm": 600, "lengthMm": 600, "thicknessMm": 9.5,
  "surfaces": ["floor", "wall"],
  "finish": "glossy", "roughness": null, "allowRotation": true,
  "faces": [
    { "url": "https://textures.example.com/textures/42/9f1c….webp", "width": 1024, "height": 1024 }
  ]
}
```

Products that are not ready have `"visualizer": null` in normal list and detail responses. Extra query parameter:
`surface=floor|wall`.

### `POST /api/visualizer/uploads`

```json
{ "kind": "room", "contentType": "image/jpeg", "bytes": 1834221 }
```

`kind` is `room`, `thumb`, or `face` (faces need `PARTNER` or `ADMIN` and a `productId`). Response:

```json
{ "key": "rooms/17/2b0f….jpg", "uploadUrl": "https://…r2.cloudflarestorage.com/…", "expiresIn": 300 }
```

400 if the type or size is not allowed (rooms and thumbnails up to 5 MB, faces up to 3 MB; JPEG or WebP).

**Built in M1:** `kind: "face"`. **M5** added `room` and `thumb` (any signed-in user, private bucket, JPEG or WebP up
to 5 MB, keys `rooms/<folder>/<uuid>.<ext>` and `thumbs/<folder>/<uuid>.<ext>` where `<folder>` is a keyed hash of the
user id). Face keys are
`textures/<productId>/<uploaderId>-<uuid>.<ext>`; the response also has `publicUrl` and the `headers` to send with the
PUT. 120 uploads per hour per user. 503 when R2 is not configured.

### `POST /api/visualizer/segment`

As built in M4 (changed from the first design, which read the photo from R2): the photo is the raw request body
(`image/jpeg`, `image/png` or `image/webp`, at most 2 MB; the frontend sends JPEG at 1024 px) and the prompt sets are
in the query, `?prompts=[[[x, y, label], …], …]` (1–8 sets of 1–16 points, x and y as fractions of the photo, label 1
to include and 0 to exclude). Nothing is stored. Response:
`{ "width": 1024, "height": 561, "sets": [{ "candidates": [{ "rle": [0, 12, 5, …], "score": 0.99, "stability": 0.97 }] }] }`
with up to three candidates per set; `rle` gives alternating run lengths of 0 and 1 pixels, row by row, starting with
0. The frontend picks the mask itself, as for the in-browser model. 503 when the fallback is off or busy. See
`documentation/api.md`.

### `POST /api/visualizer/depth`

**Added in M10:** the room measuring step's server fallback, used when detection ran on the server. Same body,
limits, sign-in, rate limit (20 per hour per user) and queue as `/segment`; nothing is stored. Response
`{ "width": 143, "height": 192, "data": "<base64>" }`: relative inverse depth at most 192 px on the long side, as
16-bit little-endian values from 0 (farthest) to 65535 (nearest). The browser fits the room's planes itself. See
`documentation/api.md`.

### `POST /api/visualizer/recommend`

```json
{
  "roomType": "bathroom", "style": "luxury", "budgetTaka": 60000, "areaSqft": { "floor": 48, "wall": 160 },
  "colours": ["white", "grey"], "surfaces": ["floor", "wall"], "text": "light grey marble floor, white walls",
  "alternatives": 3, "locale": "bn"
}
```

Response:

```json
{
  "source": "ai",
  "designs": [
    {
      "items": [
        { "surface": "floor", "productId": 42, "reason": "Light grey marble look, glossy, fits the luxury style." },
        { "surface": "wall",  "productId": 57, "reason": "Plain white, keeps the room bright." }
      ],
      "estimatedCostTaka": 54800
    }
  ]
}
```

`source` is `"ai"` or `"rules"`. 429 when the hourly limit is reached (with `Retry-After`).

**As built in M7:** as above. `style` and `budgetTaka` may be `null`, `areaSqft` may leave out either surface,
`alternatives` is 1–3 (default 1) and `estimatedCostTaka` is `null` when it cannot be worked out. An empty `designs`
list means nothing matched. The frontend sends and receives paisa (`budget`, `estimatedCost`) and maps them. See
`documentation/api.md`, "Visualizer suggestions".

### `POST /api/visualizer/events`

`{ "sessionHash": "…", "events": [{ "type": "TRY", "productId": 42 }] }`. At most 50 events per call. Response 204.

**As built in M8** (full reference in `documentation/api.md`, "Visualizer activity"): the browser sends the body as
`text/plain` with `keepalive`, so there is no CORS preflight and events still arrive while the page closes. Limit: 60
bodies per hour per IP address (`TRUST_PROXY` behind a proxy), 16 KB each. Repeats within one body count once; an
unknown product id is stored as `null`. The browser sends each type once per product and tab, waits 3 seconds to batch,
and sends nothing with `NEXT_PUBLIC_VIZ_ANALYTICS=off`, Do Not Track or Global Privacy Control. Products the page
selects by itself (the first product of a new room, the AR default) are not counted as tried.

### Designs

- `POST /api/designs`: body is the design without `id`, `shareToken` or timestamps. Response 201 with the design.
- `GET /api/designs`: the user's designs, newest first: `id`, `title`, `mode`, `roomType`, `thumbUrl`, product ids,
  `updatedAt`.
- `GET /api/designs/:id`: full design plus `photoUrl` and `thumbUrl` (presigned, 10 minutes).
- `PATCH /api/designs/:id`: changed fields only. `DELETE`: removes the design and its R2 objects.
- `POST /api/designs/:id/share`: response `{ "shareUrl": "/visualizer/d/<token>" }`. `DELETE` revokes the link.
- `GET /api/shared/designs/:token`: `{ title, mode, roomType, imageUrl, products: [{ id, name, surface, quantityBoxes }] }`.
  404 if revoked.

**As built in M5** (the full contract is in `documentation/api.md`, "Saved designs"): surfaces are stored as
`[{ id, productId, pattern, orientation, groutMm, groutColour, offsetU, offsetV, randomRotation, tiledHeightMm, paint,
boxes, areaM2 }]` (the 3D editor's surface settings, mm offsets) rather than per-surface polygons: photo geometry is
kept in `camera` (`focal35`, `lens`, `quad`, `scale`, `bases`, `outlines`, `masks` as run lengths, `prompts`), from
which the surfaces are rebuilt. `room` carries the lighting preset. Create takes `photoKey`, `photoW`, `photoH` and
`thumbKey`; responses give `photo: { url, width, height }` and `thumbUrl` (signed, 10 minutes) and `shareUrl`. The
list gives `products: [{ productId, surface, boxes }]`; the shared view gives
`products: [{ id, name, brand, size, imageUrl, surfaces, quantityBoxes }]` (boxes summed per product). Limits: 100
designs per user, 60 saves per hour, 1 MB body. Share and revoke answer `{ shareUrl }`.

**As built in M6:** `AR_SNAPSHOT` is in use: a live AR picture saved as a photo design (camera image as the photo,
marks solved from tracking). It has the same fields and checks as `PHOTO`; the frontend calls the mode `ar`.

### Visualizer assets

- `POST /api/partner/visualizer-assets` and `POST /api/admin/visualizer-assets`:

  ```json
  { "productId": 42, "source": "CATALOGUE_CROP", "sourceRef": "probity/glossy/p-010",
    "faces": [{ "key": "textures/42/…webp", "width": 1024, "height": 2048 }],
    "widthMm": 600, "lengthMm": 1200, "finish": "glossy", "allowRotation": false }
  ```

  Partner-created assets start as `PENDING`. Admin-created assets can be saved directly as `APPROVED`.
- `PATCH /api/admin/visualizer-assets/:id`: `{ "status": "APPROVED" | "REJECTED", "reviewNote": "…" }`.
  Approving also writes `widthMm`, `lengthMm`, `surfaces` and `finish` to the product if they were empty.

**As built in M1** (full reference in `documentation/api.md`, "Visualizer textures"):

- Assets carry their own `widthMm`, `lengthMm` and `surfaces` (required on create), because a partner may not edit the
  product. Approval is refused with `409` when the product already has a different size (either orientation).
- Every face must match the tile's proportions within 2% and must exist in R2 (checked with a HEAD request) before the
  asset is saved.
- `PATCH /api/partner/visualizer-assets/:id`: own asset, only while `PENDING` or `REJECTED`; saving sends it back to
  `PENDING`. Replaced images are deleted from R2.
- `DELETE /api/admin/visualizer-assets/:id`: removes the asset and its images.
- The mock API mirrors all of this. Its one difference: validation errors are `422` (the mock's usual validation
  status) where the backend answers `400`; the frontend treats both as a validation error. Mock images are kept in the
  browser's IndexedDB and served from `/mock-api/v1/visualizer/files/…`.

### Analytics
- `GET /api/admin/visualizer/stats?from=&to=`: totals per event type, top products tried and quoted.
- `GET /api/partner/analytics/visualizer?from=&to=`: the same, limited to the partner's listed products.

**As built in M8:** dates are `YYYY-MM-DD` (inclusive, UTC), default the last 30 days, at most 366. The admin view adds
`sessions`, `convertingSessions` (sessions with a quotation or cart event) and `catalogue` (visualizer-ready products,
textures pending review). The partner view leaves out shares and sessions and adds `listedProducts`. Both list the 20
most tried products. Screens: `/admin/visualizer-stats` and `/partner/analytics/visualizer` (7, 30 or 90 days).

### Frontend contracts
Each response above gets a Zod schema in `frontend/src/contracts/visualizer.ts`, a mapper in
`services/real/visualizer.ts` (taka to paisa, numeric ids to strings, as in `services/real/mappers.ts`), and an
MSW handler with the same shape.

## Product asset requirements

### Per product (minimum to be visualizer-ready)

| Field | Required | Source |
|---|---|---|
| Product id, name, brand | Yes | Existing catalogue |
| Width × length in mm | Yes | Catalogue page or manufacturer sheet; never estimated |
| Thickness in mm | Recommended | Manufacturer sheet; left empty if unknown |
| Finish (glossy, matt, polished, sugar, carving…) | Yes | Catalogue page |
| Usable surfaces (floor, wall) | Yes | Manufacturer guidance |
| Colour, pattern, style tags | Yes for AI recommendations | Admin |
| Face images | Yes, at least 1; all random faces if the catalogue shows them | Catalogue crop or manufacturer file |
| Price, availability | Existing dealer listings or reference price | Existing catalogue |

### Face image rules
- Square-on (perspective corrected), the full face edge to edge, no grout, no shadow, no logo, no "NEW" badge, no
  text.
- Aspect ratio must match `widthMm : lengthMm` within 2%. The crop tool enforces it.
- Output 1024 px on the short side (2048 px long side for 1:2 tiles), WebP quality 85, sRGB.
- Colour: no filters or auto-enhance. If a catalogue page has a visible colour cast, the admin rejects it and asks the
  manufacturer for the original file.
- Each face is stored under a new random key (never overwritten), so URLs can be cached forever.

### Admin crop tool (M1)
1. Pick a vendor catalogue and page (existing `vendors/<slug>/vendor.json` index).
2. Mark the four corners of a tile face. The tool corrects perspective to the product's aspect ratio.
3. Repeat for each random face on the page.
4. Link to a product (search), confirm size, finish and surfaces, and preview a 3 × 3 tiled patch with grout to check
   for visible seams.
5. Save. Faces upload to R2 (`textures/`), and the asset is created as approved (admin) or pending (partner).

### Catalogue reality check
The Probity pages are print layouts at 1200 px. A face image cropped from them is typically 550–1100 px, which is
enough for floor and wall views at room scale but not for extreme close-ups. Manufacturer source files can replace
crops later without code changes: the newer approved asset wins.

### 3D fixtures and environment
6–12 CC0 low-poly glTF models in total, Draco or meshopt compressed, under 300 KB each. One CC0 environment map
(1k, about 1 MB) for reflections. All stored in R2 under `models/` and `env/`, with sources listed in `credits.md`.
