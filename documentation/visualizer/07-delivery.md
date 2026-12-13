# 7. Delivery: UI/UX, roadmap, testing, deployment, cost, risks

## UI/UX implementation plan

### Routes

| Route | Change |
|---|---|
| `/[locale]/visualizer` | Rebuilt as the hub: mode picker (Photo, 3D room, Live AR), then the editor. Keeps `?product=` (preselects a product) and `?mode=` |
| `/[locale]/visualizer/ar` | Real WebXR session behind the existing capability checks; every failure leads to photo mode |
| `/[locale]/visualizer/d/[token]` | New. Shared design view (`noindex`) |
| `/[locale]/account/designs` | New. Saved designs, compare up to 3 |
| `/[locale]/admin/visualizer-assets` | New. Crop tool and approval queue |
| `/[locale]/partner/products/[id]` | New "Visualizer" tab: upload faces, see status and review notes |
| `/[locale]/partner/analytics` | New visualizer demand card |

### Entry points
- **Product page** (`components/market/buy-box.tsx`): primary "View in your room" button for visualizer-ready
  products. Other products show no button.
- **Product cards** (`components/domain/product-card.tsx`): small "Try in room" quick action for visualizer-ready
  products.
- Existing nav, footer, home section and services links to `/visualizer` stay.

**As built in M8:** the product page shows "View in your room" (opens photo mode with the product) with links "In a
3D room" and, on devices where live AR works, "Live AR". It appears for products with an approved texture, and also for
floor and wall tiles with a parsable size, which are drawn as a labelled illustration (the box says so). Cards show
the quick action only for products with a texture. The old "Visualize" link in the buy box is replaced.

### Editor layout
- **Mobile (390 px):** full-width canvas on top. A bottom sheet with tabs: Surfaces, Products, Pattern, AI, Summary.
  The main action bar is fixed at the bottom: Save, Share, Quote. Large touch targets (at least 44 px).
- **Desktop (1440 px):** canvas on the left, a 360 px control panel on the right (as the current visualizer).
- Every rendered view carries a small "Actual product texture" badge. AI suggestions carry an "AI suggestion" badge
  with the reason. A rule-based fallback shows "Suggested by filters".

### Components (`frontend/src/components/visualizer/`)

| Folder | Components |
|---|---|
| `engine/` | `TileMaterial`, `useProductTextures`, `TiledSurface`, pattern and quantity hooks |
| `photo/` | `PhotoMode`, `PhotoInput` (capture, EXIF strip, resize), `SurfaceEditor` (corners, add/remove taps), `ScaleStep`, `BeforeAfter` |
| `room/` | `RoomMode`, `RoomShell`, `Openings`, `Fixtures`, `LightPresets`, `CameraViews` |
| `ar/` | `LiveAR`, `ArCapability` (moved from the current AR page), `ArOverlay` |
| `panel/` | `ProductPicker`, `SurfaceList`, `PatternControls`, `GroutControls`, `Quantities`, `RecommendForm`, `SaveShare`, `Compare` |

Pure logic lives in `src/domain/tiling.ts` (patterns, face hash, wastage) and `src/domain/pose.ts` (homography and
camera solve), so it can be unit-tested without WebGL.

### States (every mode)
Loading (with model download progress), empty (no visualizer-ready products for this filter), WebGL not available
(photo mode still works with a 2D render fallback; message for very old browsers), detection failed (manual corners),
upload failed (retry), save failed (retry; nothing lost), offline (editing continues; saving waits), quota reached
(AI falls back to filters).

### Conversion
- **Request quotation:** opens the RFQ form prefilled with every product and its box quantity. The RFQ form today
  accepts one product (`rfq/new?product=…&qty=…`), so it is extended to accept a list (`?design=<id>` or repeated
  `items=`). The RFQ backend is still mock-only (existing dependency).
- **Add to cart:** adds the cheapest in-stock dealer listing for each product with the calculated boxes. It needs the
  frontend `cart` area wired to the existing backend cart routes. That wiring is included in M5.

**As built in M5:**
- Every quantities card (3D room, photo mode, compare) has "Request a quotation for all N tiles" and "Add all N tiles
  to cart". The quotation link is `/rfq/new?items=<productId>:<boxes>&…&title=<design name>`; the form lists the
  products with editable boxes (and can drop one), the quantity becomes their total in boxes, and the request stores
  `items: [{ productId, name, boxes }]`. Partners see the list on the inquiry page; the quotation builder still quotes
  one product line at a time. The RFQ backend is still mock-only.
- Add to cart: with the `cart` area live (opt-in in `NEXT_PUBLIC_REAL_AREAS`, needs `catalog` live), the frontend
  uses the backend cart, cash-on-delivery checkout and order list (`documentation/api.md`, "Cart and orders") and
  adds each product's cheapest in-stock listing. Without it, the mock cart takes each product's cheapest variant with
  stock. Products that cannot be added are reported. With the default areas (live catalogue, mock cart) real products
  cannot go in the mock cart; switch `cart` on with the live catalogue.

### Accessibility and language
- All copy in `messages/source/*.json` as `[bn, en]` pairs. `scripts/check-messages.mjs` must pass. Numbers are shown
  with the existing `useFormat` helpers (Bengali digits in `bn`).
- Canvas views have a text summary next to them (surfaces, products, quantities) for screen readers.
- Every control is reachable by keyboard. Corner handles move with arrow keys. Colour contrast follows the existing
  `contrast.test.ts` rules.

**As built in M8:** `tests/e2e/visualizer-a11y.spec.ts` runs axe (WCAG 2.0/2.1 A and AA) on the 3D room with
suggestions open, photo mode, the AR fallback, a product page and both statistics pages, at 390 px and 1440 px. Fixes
it led to (site-wide): tab triggers no longer point `aria-controls` at panels that do not exist (`TabsTrigger` takes
`hasPanel` where a `TabsContent` follows); the primary button's hover and pressed states darken instead of fading
(the faded state failed contrast); the lot table header and dealer link on product pages use darker colours; the
product card image link is hidden from screen readers (the name link next to it has the same target).

## Roadmap

Each milestone ends with a report (files created, modified and deleted; dependencies; test and build results; open
issues; how to test) and waits for approval. Estimates assume one developer working with Claude.

| Milestone | Content | Estimate |
|---|---|---|
| **M0** Prerequisites | DigiTiles: fix git, Probity permission, R2 buckets and token, backend host details, Gemini key check. Claude: these documents | 1 week (parallel) |
| **M1** Data and assets | Prisma migration; R2 service; upload, asset and product-list endpoints; admin crop tool and approval queue; partner Visualizer tab; contracts, real services, mocks; backend test setup; first 10 curated products | 2–3 weeks |
| **M2** Tile engine and 3D room | `TileMaterial`, all patterns, grout, faces; quantities per surface; parametric room, openings, fixtures, light presets, camera views; replaces the CSS-tilt view | 2–3 weeks |
| **M3** Photo restyle (manual) | Photo input with EXIF removal; manual floor and wall corners; camera solve; scale step; lighting transfer; before/after; export image | 2–3 weeks |
| **M4** AI detection | Detection worker with automatic seed points; masks to polygons; add/remove taps; server fallback endpoint | 1–2 weeks |
| **M5** Save, share, compare, convert | Designs API and screens; thumbnails; share page and revoke; compare; multi-product RFQ prefill; cart area wiring and add to cart | 2 weeks |
| **M6** Live AR | WebXR session, hit-test floor, outline taps, live controls, light estimation, depth occlusion, snapshot to design, fallbacks | 2 weeks |
| **M7** AI recommendations | Recommend endpoint with candidate filter, Gemini, validation, rules fallback, cache; guided form; three alternatives; style tags in admin | 1–2 weeks |
| **M8** Analytics and polish | Events, admin and partner stats; product page and card entry points; accessibility, i18n and performance pass; curate the remaining launch products; update `COMPATIBILITY.md` and `api.md` | 2 weeks |
| **M9** Search by image (added after M8) | Replaces the staged `/image-search`: the customer frames a tile in a photo; colours, detail and grain are measured in the browser (photo never uploaded) and compared with approved textures, mock swatches or live colour and pattern words; results say what they were compared with and that they are look-alikes, not an identification | 1 week |
| **M10** Walls from depth (added after M9) | After detection, a depth model (Depth Anything V2 Small, in the browser; server fallback) measures the room; floor, walls and ceiling are fitted as planes, giving the lines where walls meet the floor (also behind furniture), the room's corners and the wall tops. These place the floor rectangle and each wall's foot line and outline; when nothing usable is found, the floor-outline corners are kept and the page says so | 1 week |

Total: about 16–21 weeks. M6 (live AR) and M7 (AI recommendations) do not depend on each other and can swap order.

```mermaid
flowchart LR
  M0 --> M1 --> M2 --> M3 --> M4 --> M5
  M2 --> M6
  M5 --> M7 --> M8
  M6 --> M8
```

## Testing strategy

| Level | What | Tools |
|---|---|---|
| Unit | Pattern coordinates (straight, brick, diagonal, herringbone), face hash stability, wastage and boxes per surface against `domain/calculator.ts`, camera solve on synthetic photos (known camera, error below 1%), polygon simplification, recommendation id validation, contracts and mappers | Vitest |
| Component | Product picker filters, surface editor keyboard moves, recommend form states, save/share states | Vitest + Testing Library |
| Backend routes | Auth and ownership on designs; share and revoke; partner asset scope; admin-only approval; upload type and size limits; rate limits; recommendation fallback when Gemini fails | `node:test` + supertest against a test database |
| End to end | Photo flow with a fixture image and manual corners (detection off); 3D room renders and pattern switch; save, share, open link, revoke; compare; RFQ prefill quantities; AR page fallback in desktop Chromium; admin crop and approve; partner upload; role access; axe on every new page | Playwright at 390 px and 1440 px, mock mode |
| Visual | Screenshot comparison of the 3D room and a photo render with fixed inputs (software WebGL in CI) | Playwright screenshots |
| Devices (manual) | Live AR on at least two ARCore phones (one mid-range); photo mode on a non-ARCore Android, an iPhone in Safari, desktop Chrome, Firefox and Safari; frame rate and memory with real textures | Chrome remote debugging, Safari Web Inspector |
| Accuracy | For 10 launch products: rendered tile size against a measured photo of a real installation; colour checked side by side against a physical sample | Manual QA checklist |

Each milestone runs `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e` and `npm run build` in
`frontend/`, plus the backend route tests and `npx prisma migrate dev` against a local database.

## Deployment plan

Claude does not deploy, commit or push. The DigiTiles team performs these steps.

1. **R2:** create a private bucket (for example `digitiles-rooms`) and a public bucket (for example
   `digitiles-textures`) with a custom domain or the r2.dev URL. Add a CORS rule allowing `PUT` and `GET` from the
   site origins. Add a lifecycle rule deleting `rooms/tmp/` after 1 day. Create an API token limited to these
   buckets.
2. **Backend environment** (new variables, also added to `backend/.env.example`): `R2_ACCOUNT_ID`,
   `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BUCKET`, `R2_PUBLIC_BASE_URL`,
   `SEGMENT_FALLBACK=on|off`, and (M8) `TRUST_PROXY` (number of proxy hops, e.g. `1`, when the API sits behind
   a proxy, so per-address rate limits work). Existing `GEMINI_API_KEY` and `GEMINI_MODEL` are reused (as built in M7, also for
   suggestions; `RECOMMEND_TEXTURES_ONLY=true` limits suggestions to products with an approved texture).
3. **Database:** `npx prisma migrate deploy` on the production database before the new backend version starts.
   The migration only adds columns and tables.
4. **Frontend build variables:** add `visualizer` (and later `cart`) to `NEXT_PUBLIC_REAL_AREAS`, and set
   `NEXT_PUBLIC_TEXTURE_BASE_URL` (used in the security headers). Rebuild and deploy as today
   (`npm run cf:build`, then deploy).
5. **Order:** backend first (new endpoints are unused until the frontend area is switched on), then the frontend.
6. **Rollback:** remove `visualizer` from `NEXT_PUBLIC_REAL_AREAS` and redeploy the frontend. The visualizer then runs
   on mocks. The database additions are harmless if left in place.
7. **Feature flag for live AR:** `NEXT_PUBLIC_ENABLE_LIVE_AR`, so live AR can be turned off without affecting photo
   mode. As built in M6: on unless set to `false` (build-time). The site's `Permissions-Policy` header allows
   `xr-spatial-tracking` and `camera` for its own pages; both are needed for live AR and its snapshot.
8. **Analytics switch (M8):** `NEXT_PUBLIC_VIZ_ANALYTICS=off` (build-time) stops the anonymous visualizer events.
   Mention the anonymous usage counts in the privacy policy before launch.
9. **Launch products (M8, DigiTiles team):** with written Probity permission, use the admin "Tile textures" page to
   crop and approve the remaining launch products (target 30–100), for each: size in mm, surfaces, finish, colour,
   pattern and style tags; preview the 3 × 3 patch for seams; then check accuracy on the first 10 as in the testing
   table. `/admin/visualizer-stats` shows how many products are ready and how many textures wait for review.

## Cost estimation (monthly, at launch)

| Item | Free allowance | Expected use | Cost |
|---|---|---|---|
| Cloudflare R2 storage | 10 GB-month | Textures about 0.1 GB (100 products × 4 faces × 250 KB); room photos at 400 KB each, so about 20,000 saved photos fit | $0 |
| R2 operations | 1M writes, 10M reads | Uploads and texture reads well below this | $0 |
| R2 egress | Free on all plans | | $0 |
| Gemini API | Free tier with per-minute and per-day caps (current numbers on Google's rate-limit page) | Recommendations cached 24 h, 20 per user per hour | $0 |
| Segmentation | On the phone | Server fallback on the existing backend host | $0 extra |
| Cloudflare Workers | Current plan | Slightly larger static bundle | $0 extra |
| 3D models, environment map | CC0 | | $0 |

**When costs appear:** R2 above 10 GB is $0.015 per GB-month (about 25,000 more photos for $0.15). If Gemini's free
caps are hit, the rules fallback keeps the feature working; a paid tier is a billing switch. If server detection load
grows, the backend host may need more CPU.

## Risks and dependencies

| Risk | Impact | Mitigation |
|---|---|---|
| No git repository at `e:\digitiles` | Changes cannot be reviewed or reverted | Fix before M1 (blocking) |
| Probity image rights not confirmed | Textures cannot go live | Written permission before curation (blocking for launch) |
| Catalogue crops have low resolution or colour casts | Lower realism | Admin QA with a tiled preview; manufacturer source files replace crops later |
| Segmentation model licence or quality | Detection cannot ship, or is often wrong | Licence check in M4; manual corners always available; add/remove taps |
| Photo camera solve fails for unusual photos | Wrong perspective | Rectangle enforcement, grid preview, scale step |
| Gemini free-tier caps or terms change | Recommendations unavailable | Rules fallback; cache; provider behind one service |
| WebXR feature support varies across Android devices | Inconsistent live AR | Required features only; optional features gated; photo mode fallback. As built in M6, the flow is tested only with a stand-in WebXR runtime in desktop Chrome; real ARCore phones must be tried before launch (device matrix) |
| In-memory rate limits | Reset on restart; not shared across instances | Acceptable for one instance; move to a shared store if scaled out |
| RFQ backend is mock-only | Quote requests do not reach dealers in live mode | Existing dependency, flagged; cart, checkout and the order list work live after M5 with the opt-in `cart` area |
| Backend host size unknown | Server detection fallback may be slow | `SEGMENT_FALLBACK` switch; manual corners |
| Scope (16–21 weeks) | Late launch | Milestones ship value in order: 3D (M2), photo (M3), then AI and AR |
