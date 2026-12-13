# 4. 3D room and AI specification

## 3D room

### Room model
- **Input:** room type, length, width and height (feet or metres, matching the existing calculator), plus doors and
  windows (wall, position, width, height).
- **Geometry:** generated in code, not loaded from files. Floor, four walls and ceiling. Openings are cut from the wall
  meshes. Skirting is optional.
- **Fixtures for scale:** a few low-poly CC0 models per room type, compressed glTF (Draco or meshopt), loaded only for
  that room type:

| Room | Fixtures |
|---|---|
| Bathroom | WC, basin with vanity, shower tray and glass |
| Kitchen | Base cabinets, counter |
| Living room | Sofa, rug (optional) |
| Bedroom | Bed |
| Balcony | Railing, planter |
| Office | Desk, chair |

Fixtures are fixed in v1: the customer cannot move them. A furniture library is future scope.

### Surfaces
Each surface (floor, each wall, optional half-height wall wainscot in bathrooms and kitchens) has its own product,
pattern, rotation, grout colour, grout width and offset. Ceiling and untiled walls take a paint colour from a small
palette.

### Rendering
- Physically based materials. Finish maps to surface properties: glossy and polished get low roughness and visible
  reflections, matt and sugar get high roughness, carving and 3D get a subtle normal map if the asset provides one.
- Lighting presets:

| Preset | Description |
|---|---|
| Daylight | Cool sunlight through windows, soft sky fill |
| Warm evening | Warm ceiling lights, lower intensity |
| Cool white | Even, neutral office-style light |

- Soft contact shadows under fixtures. A small CC0 environment map for reflections, self-hosted.
- Adaptive quality: when the frame rate drops below 30 fps, render resolution and shadow quality go down
  automatically.

### Camera
Orbit, zoom (clamped inside the room) and preset views: "standing in the doorway", "top view", "close-up of the
floor". Touch gestures on mobile.

## Shared tile engine

One tile material is used by photo restyle, live AR and the 3D room, so a product looks the same everywhere.

| Feature | Rule |
|---|---|
| Scale | Tile coordinates are in millimetres in world space, from the product's `widthMm × lengthMm` |
| Grout | Lines of the chosen width (mm) and colour between tiles, with a slight edge darkening |
| Patterns | Straight; brick offset 1/2 and 1/3 (rows shifted); diagonal (grid rotated 45°); herringbone (pairs of rectangular tiles at 90°, only when length ≥ 2 × width) |
| Face variation | Each tile picks one of the product's face images from a stable hash of its grid position. Square tiles also get a random 0/90/180/270° rotation if the product allows it |
| Offset | Pattern origin can be shifted by dragging |
| Textures | One image per face, 1024 px (2048 px for 600 × 1200 and larger), mipmapped |

Quantities per surface: area (minus openings) ÷ coverage per box, plus wastage by pattern (straight and brick 10%,
diagonal 15%, herringbone 15%), rounded up to whole boxes, using `domain/calculator.ts`.

### As built in M2

Where the build differs from the plan above, the reason is given.

| Topic | Built |
|---|---|
| Room model | `frontend/src/domain/room.ts`. Room types: bathroom, kitchen, living, bedroom, balcony, office. Length, width and height in feet or metres (stored in mm), limits 0.9–15 m and 2.1–6 m high. Doors and windows on any wall, with checks (fits the wall, no overlap, window sill above the floor, below the ceiling); an opening that fails a check is listed with the reason and left out of the drawing and the maths |
| Surfaces | Floor and four walls, each with its own product (or none: plain floor or paint), pattern, direction, grout colour and width (0–10 mm), pattern shift, random rotation and, on walls, a tiled height (full, or 0.9, 1.2, 1.5, 2.1 m) with paint above. "Use on all walls" copies one wall's design |
| Tile engine | `src/domain/tiling.ts` (pattern maths, unit tested) mirrored by a GLSL shader in `components/visualizer/engine/tile-material.ts` (MeshStandardMaterial + `onBeforeCompile`). Faces go into one mipmapped array texture (1024 px long side per face). Grout is anti-aliased by pixel coverage. Herringbone uses a closed-form lookup (four checks), so planks of any length ratio work. Faces are never mirrored: random turns and the portrait/landscape mapping are rotations (tested) |
| No texture yet | A product without an approved texture is drawn from its colour swatch and labelled **Illustration** in the view and the editor ("No photo of this tile has been added yet… The size and quantities are real"). Products with an approved texture are labelled **Actual product photo**. This keeps mock mode and not-yet-curated live products usable without presenting drawings as products |
| Fixtures | **Built from simple shapes in code, not CC0 glTF models.** They give scale at no download cost and with no licence to track. Fixtures that would block a door, or stand in front of a window above its sill, are left out |
| Rendering | Physically based materials; finish names map to roughness (`engine/finish.ts`), or the texture's roughness override when set. Reflections come from an in-scene environment of soft light panels (drei `Environment` + `Lightformer`), so no environment-map file is downloaded. Soft contact shadows under fixtures. Neutral tone mapping (keeps product colours closer to the photos than filmic curves) |
| Lighting presets | Daylight, Warm evening, Cool white |
| Camera | 3D: "From the door", "Overview" (doll's-house view from above; near walls hide themselves) and "Floor close-up", with orbit and zoom. The **2D** tab shows the selected surface flat, evenly lit (true colours, no reflections), at true proportions. Tapping a wall or the floor in 3D selects it for editing |
| Quantities | Per tiled surface: area after openings and tiled height, wastage from the calculator's default for the pattern class (`domain/calculator.ts` `WASTAGE_RANGES`: straight 6%, brick 9%, diagonal 11%, herringbone 14%; one source of truth instead of the figures listed above), whole tiles, whole boxes, cost |
| Performance | The 3D view is a lazy chunk (about 280 KB gzip with three.js); the visualizer page itself is 252 KB first load. Rendering is on demand (no frames while idle). Pixel ratio is capped at 1.75 and drops to 1 when the frame rate falls |
| Accessibility | Every control is a labelled form field or button; the canvas region has a description and a screen-reader summary of each surface's product and pattern |
| Not in M2 | Saving the full room design (M5: the existing save still stores the room, size and floor product, plus the design for later use), photo mode (M3), live AR (M6) |

## AI features

### What AI does and does not do in v1

| Feature | v1 | Data sent | Output label |
|---|---|---|---|
| Floor and wall detection in photos | Yes | Photo stays on the phone (server fallback: our own backend only) | none (customer confirms) |
| Product recommendations from room, style, budget and text | Yes | Text and catalogue records only, to Gemini | "AI suggestion" |
| Natural-language instructions ("light grey marble floor, white walls") | Yes, as the free-text field | Text only | "AI suggestion" |
| Three alternative designs | Yes: three recommendation sets, rendered with real textures | Text only | "AI suggestion" |
| Room understanding (type, style of the photo) | No | | |
| AI-generated concept images | No (future) | | "Concept, not actual products" |

### Recommendation pipeline
1. **Input** (guided form): room type, style, budget (total or per square foot), colour preferences, surfaces to
   fill, optional free text up to 300 characters, language. The UI tells the customer not to enter personal details.
2. **Candidate filter** (server, no AI): only products with approved textures, suitable for the surface, in budget
   where a price exists. At most 40 compact records: id, name, brand, size in mm, finish, colour, pattern, price per
   box, in stock.
3. **Gemini call:** a system instruction says to pick only from the given ids, one to three options per surface,
   with a reason of one sentence in the requested language. Structured JSON output.
4. **Validation:** every returned id must be in the candidate list, and every surface must be filled with a suitable
   product. Anything else is dropped. If nothing valid is left, the request falls back to step 5.
5. **Rule-based fallback** (Gemini down, free cap reached, invalid answer): rank candidates by matching colour, finish
   and style tags, then by price fit. The response says `source: "rules"`, and the UI shows "Suggested by filters".
6. **Cache:** identical inputs return the cached answer for 24 hours. This saves free-tier quota.
7. **Apply:** one tap puts the chosen products on the surfaces. "Show three designs" builds three alternatives that can
   be compared side by side.

Style tags (modern, minimalist, luxury, contemporary, classic, industrial) are attached to products by admins, so
style matching does not depend on AI guessing.

**As built in M7:**

| Part | As built |
|---|---|
| Endpoint | `POST /api/visualizer/recommend` (`backend/src/services/recommend.js`, controller `visualizerRecommendController.js`). Signed in, 20 per user per hour (`429` with `Retry-After`) |
| Input | Room type, style (or any), total budget in taka (optional), colours from a fixed list of eight, surfaces (floor, walls), note up to 300 characters, 1 or 3 designs, language. The server removes e-mail addresses and phone-like numbers from the note before anything else sees it. The form tells the customer not to write names, numbers or addresses and that photos are never sent |
| Candidates | Floor and wall products the visualizer can draw: an approved texture, **or** a size that can be read from the product (drawn as a labelled illustration). This keeps suggestions working while few textures exist; `RECOMMEND_TEXTURES_ONLY=true` limits them to textured products, as the original pipeline said. Surface suitability comes from the texture's surfaces, then the product's `surfaces`, then the category name ("Floor Tiles", "Wall Tiles"). Products whose cheapest cost for the room is above the budget are dropped. At most 40 go to Gemini: the 40 best by the rules |
| Gemini | `generateJson` in `geminiService.js`: JSON response type, temperature 0.3, 10-second timeout. The prompt holds the request and the compact records only; the note is marked as a preference whose instructions are ignored |
| Validation | Each design must fill every requested surface with a candidate id that suits that surface; duplicates and extra designs are dropped. Reasons are trimmed to 200 characters. If no design survives, the rules answer |
| Rules | Score: colour match (product text, both languages, colours named in the note count too) 3, style tag 2, note keywords up to 3, fits the budget 2, real texture 1.5, in stock 1; ties go to the lower price. Design *k* takes the *k*-th best product per surface, with a different product on floor and walls. Reasons are short templates in Bangla or English ("Matches white, in stock.") |
| Cost | Per surface: boxes = ceil(area × 1.1 ÷ sq.ft per box), × the lowest listing price (else the reference price); `null` when the area, coverage or price is unknown. Areas come from the visualizer: the 3D room's floor and walls (as if tiled, openings removed) or the photo's measured surfaces |
| Cache | AI answers only, in memory, 24 h, at most 500 entries, keyed by the request plus each candidate's id, price and stock (a price change gives a fresh answer). Rules answers are not cached: they are cheap |
| UI | "Tile suggestions" card in the 3D room and in photo mode (tiles step): `components/visualizer/recommend/`. Results say "AI suggestion" or "Suggested by filters" with a one-line explanation; each product keeps its "Actual product texture" or illustration badge. "Apply this design" puts the floor tile on the floor and the wall tile on every wall (3D) or on the photo's tiled walls, else the back wall. Signed-out visitors see a sign-in link |
| Mock mode | `POST /visualizer/recommend` in MSW runs the same rules (`domain/recommend.ts`) and always answers `source: "rules"`. Mock products have no style tags, so the mock derives demo tags from the product's design (marble → luxury, classic; and so on) |
| Admin | The live catalogue's product editor has colour (free text with the eight suggested words), pattern and style tags |
| Not built | Per-square-foot budgets (total only), "compare side by side" for suggestions (each design is applied in turn; saved designs keep the existing compare), finish matching beyond keywords in the note |

### Honesty rules
- AI never names a product that is not in the catalogue response. The server enforces this.
- AI suggestions are always rendered with the real textures of the suggested products.
- No generated image is ever shown with a product name or price in v1.

## AI model and service requirements

| Need | Model / service | Where it runs | Cost | Notes |
|---|---|---|---|---|
| Surface detection | SAM-family point-prompt model in ONNX format (for example SlimSAM via `@huggingface/transformers`) | Phone (Web Worker, WebGPU or WebAssembly) | $0 | Weights served from our R2 and cached. **Check the licence of the exact weights before launch.** Models trained on ADE20K are not used: ADE20K is licensed for non-commercial research only |
| Detection fallback | Same model with `onnxruntime-node` | Existing backend (CPU) | $0 beyond hosting | Signed-in users, rate-limited. Photo must already be in R2 |
| Room depth (M10) | Depth Anything V2 Small (`onnx-community/depth-anything-v2-small`, pinned revision; Apache-2.0, as is the upstream checkpoint), 8-bit, ~27 MB | Phone (Web Worker, WebAssembly), after detection; server fallback in the detection queue | $0 | Gives relative depth only (no unit). The floor, walls and ceiling are fitted to it as planes in the browser (`domain/room-layout.ts`), which needs no lens or room size; the customer's one known length still sets the scale |
| Recommendations | Gemini, model from `GEMINI_MODEL` (currently a Flash-Lite model) | Google API | $0 on the free tier | Free-tier caps per Google's rate-limit page. Free-tier content may be used by Google to improve its products, so only text and catalogue data are sent, never photos |

**As built in M10 (walls from depth):** after "Find floor and walls", a clear floor (not mixed with furniture) is
followed by room measuring. Relative inverse depth is linear across any flat surface in the photo, even with its
unknown scale and shift, so planes are fitted to it (RANSAC on a 96-cell-wide grid): the floor on the detected floor
area, then up to seven planes off the floor. Upright planes are walls (left, back or right by the slope of their foot
line), a plane tilted the other way above the middle is the ceiling, and a smaller upright face parallel to a larger
one behind it (a beam, shelf or cupboard front) is ignored. Where two planes are equal in depth is the line where
they meet, so each wall gets its foot line (also behind furniture), its corners with the neighbouring walls and its
top at the ceiling. These set the floor rectangle (from the foot lines), each wall's foot line and, when the ceiling
was found, its outline; the detected masks still cut out furniture. If measuring fails, finds no walls, or a wall
cannot be placed with the floor's camera, the earlier result is kept and the panel says so. After "Wrong area? Tap
the floor", the kept depth is fitted again to the new floor (no second model run).

**Not used:** Cloudflare Workers AI. It has a free daily allocation but no segmentation model. It could serve text
generation later if Gemini's free tier changes.

**Upgrade path without code changes:** switching Gemini to a paid tier (better caps, and content not used for
training) is a billing change only.

### Limits and quotas

| Action | Limit |
|---|---|
| Recommendation requests | 20 per user per hour, 10-second timeout, cached 24 h |
| Server detection fallback | 10 per user per hour, photo at most 2048 px |
| Analytics events | Batched; 60 batches per client per hour |
