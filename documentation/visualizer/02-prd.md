# 2. Product requirements

## Goal

Let customers see **real DigiTiles products** in **their own rooms** before they buy, and help them choose products,
then turn a design they like into a quotation request or a cart.

## Users

| User | Needs |
|---|---|
| Customer (signed out) | Try tiles on a photo or in a 3D room, compare, download, share |
| Customer (signed in) | All of the above, plus save designs, reopen and edit them, request a quotation, add to cart |
| Partner (dealer, manufacturer) | Upload visualizer textures for their products, see anonymised demand for them |
| Admin | Crop textures from catalogues, approve or reject partner textures, see platform statistics |

## Principles

1. **Accuracy first.** Only approved product textures, at the product's real size in millimetres. If a product has no
   approved texture, it is shown as "not yet available in the visualizer", never with a stand-in image.
2. **Three output types are kept apart and labelled:**
   - *Actual product texture*: what the visualizer renders.
   - *AI suggestion*: a recommendation of real catalogue products.
   - *Concept image*: AI-generated art. **Not in v1.** If added later, it is watermarked "Concept, not actual products"
     and never links to purchase.
3. **Works on every phone.** Live AR is an extra for phones that support it. Photo mode is available everywhere.
4. **Free to run.** No paid AI or GPU services in v1. Every AI step has a manual or rule-based fallback.
5. **Part of the marketplace.** Every design leads to product pages, a quotation request or the cart.

## Scope

### MVP (v1)

**Shared**
- One visualizer hub at `/visualizer` with three modes: Photo, 3D room, Live AR.
- Product picker limited to visualizer-ready products, filterable by floor/wall, size, finish, colour and price.
- Per surface: product, layout pattern, rotation, grout colour, grout width, pattern offset.
- Patterns: straight, brick 1/2, brick 1/3, diagonal 45°, herringbone (rectangular tiles only), random face and
  rotation variation where the product has several faces.
- Quantity and cost per surface and in total (boxes, with wastage by pattern), using the existing calculator rules.
- Before/after slider (photo mode). Compare up to 3 saved designs side by side.
- Save (signed in), download image, share an unlisted link, revoke the link.
- Request quotation (prefilled with every product and quantity) and add to cart (cheapest in-stock dealer listing).
- Bengali and English throughout. Mobile-first, accessible (keyboard, screen reader labels, contrast).

**Photo restyle**
- Take a photo or upload one (JPEG, PNG or WebP, up to 10 MB). Location data is removed before upload.
- AI suggests the floor and walls. The customer adjusts corners or taps to add or remove areas. Manual corners are
  always available.
- Floor and each visible wall can get its own product.
- Scale from one known length (for example "this wall is about 10 ft"), defaulting to the room dimensions if given.
- The original light and shadows of the photo are kept on the new tiles.

**Live AR (ARCore Android in Chrome)**
- Floor only. Point at the floor, tap to mark the area, see the tile at real size, change product, pattern and grout
  live.
- Snapshot saves the current view as a photo design that can be edited later.
- Every other device sees a clear message and goes to photo mode.

**3D room**
- Room type (bathroom, kitchen, living room, bedroom, balcony, office) and dimensions L × W × H.
- Doors and windows (position and size), a few room-specific fixtures for scale (for example WC, basin and shower
  in a bathroom; bed in a bedroom).
- Orbit, zoom and preset camera views. Lighting presets: daylight, warm evening, cool white.
- Glossy and matt finishes look different (physically based materials).

**AI**
- Guided form: room type, style (modern, minimalist, luxury, contemporary, classic, industrial), budget, colour
  preferences, surfaces, plus optional free text in Bengali or English.
- Returns products per surface from the real catalogue, with a short reason. One tap applies them to the design.
- Floor and wall suggestions in photos (see photo restyle).

**Partners and admin**
- Admin crop tool: open a catalogue page, mark the four corners of each tile face, link to a product, save faces.
- Partner upload of faces for their own products, which waits for admin approval.
- Admin approval queue. Admin can also create textures directly.
- Analytics: admin sees platform totals. Partners see anonymised try, save, quote and cart counts for their products.

### Future (not in v1)
AI concept images; ready-made GLB room templates; furniture library and room planning; borders, strips and mixing two
products on one surface; wall detection in live AR; iPhone object preview (Quick Look); chat assistant; photo-to-3D
reconstruction; compressed GPU textures (KTX2); live RFQ backend.

## Success measures

| Measure | Target (first 3 months) |
|---|---|
| Visualizer sessions that apply at least one product | ≥ 60% |
| Photo sessions where detection is accepted with at most small adjustments | ≥ 50% |
| Designs leading to an RFQ or cart action | ≥ 8% |
| 3D first frame on a mid-range Android over 4G | < 3 s |
| Frame rate on a mid-range Android | ≥ 30 fps |
| Running cost of AI services | $0 |

## User journeys

### Photo restyle (all devices)

```mermaid
flowchart TD
  A[Product page: View in your room] --> B{Live AR supported?}
  H[Visualizer hub] --> B
  B -- yes --> AR[Offer Live AR or Photo]
  B -- no --> P[Photo mode]
  AR -- Photo --> P
  P --> C[Take or upload photo]
  C --> D[Privacy notice, first time only]
  D --> E[AI suggests floor and walls]
  E --> F[Customer adjusts corners / taps to add or remove]
  F --> G[Set scale: one known length]
  G --> I[Pick product per surface, pattern, grout]
  I --> J[Before/after, quantities and cost]
  J --> K{Next}
  K --> L[Save / Download / Share]
  K --> M[Request quotation]
  K --> N[Add to cart]
  K --> O[AI: suggest products]
  O --> I
```

### Live AR (ARCore Android)

```mermaid
flowchart TD
  A[Open Live AR] --> B[Capability check]
  B -- unsupported, denied, insecure --> P[Photo mode with explanation]
  B -- ok --> C[Point at floor: reticle appears]
  C --> D[Tap corners to mark floor area]
  D --> E[Tiles at real size on the floor]
  E --> F[Change product, pattern, grout live]
  F --> G[Snapshot]
  G --> H[Saved as a photo design, editable later]
```

### 3D room

```mermaid
flowchart TD
  A[Visualizer hub: 3D room] --> B[Room type and L x W x H]
  B --> C[Doors and windows]
  C --> D{Choose products}
  D -- myself --> E[Product picker per surface]
  D -- AI --> F[Style, budget, colours, free text]
  F --> G[AI suggestion: real products per surface]
  G --> E
  E --> H[Pattern, grout, lighting preset]
  H --> I[Orbit and compare]
  I --> J[Save / Share / Quote / Cart]
```

### Partner texture upload and approval

```mermaid
flowchart LR
  A[Partner: product page, Visualizer tab] --> B[Upload face images + confirm size and finish]
  B --> C[Status: pending]
  C --> D[Admin approval queue]
  D -- approve --> E[Live in visualizer]
  D -- reject with note --> F[Partner fixes and resubmits]
  G[Admin crop tool on catalogue page] --> E
```
