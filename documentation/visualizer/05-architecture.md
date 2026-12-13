# 5. Architecture, technology, security and performance

## System architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js on Cloudflare Workers)"]
    Hub["/visualizer hub"]
    Photo["Photo mode"]
    Room["3D room (React Three Fiber)"]
    AR["Live AR (WebXR)"]
    Engine["Shared tile engine<br/>TileMaterial, patterns, quantities"]
    Worker["Web Worker<br/>segmentation model"]
    MSW["MSW mock API<br/>(mock mode)"]
    Hub --> Photo & Room & AR
    Photo & Room & AR --> Engine
    Photo --> Worker
  end
  subgraph API["Express API (existing host)"]
    Viz["/api/visualizer/*"]
    Designs["/api/designs/*"]
    Assets["/api/admin|partner/visualizer-assets"]
    Rec["recommend: candidate filter, Gemini, validation, rules fallback"]
    Seg["segment fallback (onnxruntime-node)"]
    Prisma["Prisma"]
  end
  DB[(PostgreSQL)]
  R2[("Cloudflare R2<br/>textures: public<br/>rooms, thumbs: private")]
  Gemini["Gemini API (free tier)<br/>text only"]

  Browser -- REST + JWT --> API
  Browser -- presigned PUT/GET --> R2
  API --> Prisma --> DB
  API -- S3 API --> R2
  Rec --> Gemini
```

### Request flows

**Save a photo design**
1. Browser removes EXIF data and resizes the photo, then calls `POST /api/visualizer/uploads` with `kind: "room"`.
2. API checks the token, type and size, and returns a presigned PUT URL for `rooms/<userId>/<uuid>.jpg`.
3. Browser uploads directly to R2, renders a thumbnail and uploads it the same way (`kind: "thumb"`).
4. Browser calls `POST /api/designs` with the keys, surfaces, camera solve and products. API checks that the keys
   belong to the user and that the products exist.

**Recommendation:** browser calls `POST /api/visualizer/recommend`. API filters candidates from PostgreSQL, calls
Gemini with text only, validates ids, falls back to rules if needed, caches, and responds.

**Live versus mock:** a new `visualizer` area in `NEXT_PUBLIC_REAL_AREAS`. When it is off, MSW serves every endpoint
below with the same contracts, and designs are stored in local storage.

## Technology selection

| Need | Chosen | Alternatives considered | Reason |
|---|---|---|---|
| 3D rendering | `three` with `@react-three/fiber` v9 and `@react-three/drei` | Babylon.js; plain three.js | Fits the React 19 codebase; largest ecosystem; drei provides orbit controls, environment maps, shadows and an adaptive-performance monitor. Loaded only on visualizer routes |
| Graphics API | WebGL 2 | WebGPU | WebGL 2 runs on practically all phones in the target range. WebGPU support is still uneven and not needed for this scene size |
| Live AR | WebXR Device API (`immersive-ar`, `hit-test`), optionally via `@react-three/xr` | 8th Wall-style commercial SDKs; native apps | Free and standards-based. Commercial web-AR SDKs cost money and still cannot retexture floors on iOS |
| Photo geometry | Own homography and camera solve (`domain/pose.ts`) | OpenCV.js | The maths is small; OpenCV.js would add about 8 MB |
| Surface detection | SAM-family point-prompt model in a Web Worker (`@huggingface/transformers`, ONNX Runtime Web); as built, SAM 2.1 tiny | SegFormer or OneFormer on ADE20K; MediaPipe; Gemini image understanding | ADE20K-trained weights are non-commercial. MediaPipe's segmenters have no floor or wall class. Gemini must not receive photos on the free tier |
| Server detection fallback | `@huggingface/transformers` (which brings `onnxruntime-node`) on the existing backend | Workers AI; Replicate | Workers AI has no segmentation model; Replicate costs money |
| Recommendations | Gemini through the existing `geminiService.js` | Claude; OpenAI; Workers AI LLMs | Already integrated and configured, free tier available, handles Bengali. Provider can be swapped behind the service |
| Object storage | Cloudflare R2 via the S3 API (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) | Static files in `public/`; PostgreSQL blobs; S3 | 10 GB free, no egress fees, same vendor as the frontend; avoids the Workers static file limit and redeploys for new textures |
| Texture format | WebP, 1024 or 2048 px | KTX2 / Basis | WebP is simple and small to download. KTX2 saves GPU memory and is planned for later |
| Room fixtures | Low-poly CC0 glTF, Draco or meshopt compressed | Paid model libraries; Blender-made models | Free and licence-clean; a few models per room type are enough for scale |

### New dependencies (to be installed when the milestone is approved)

| Package | Side | Milestone |
|---|---|---|
| `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei` | frontend | M2 (installed: three 0.187, fiber 9.8, drei 10.7) |
| `@huggingface/transformers` | frontend | M4 (installed: 4.3.2; loaded only in the detection worker) |
| `@react-three/xr` (only if lighter than raw WebXR for our needs) | frontend | M6 (not installed: live AR uses three's own WebXR support) |
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | backend | M1 |
| `@huggingface/transformers` (brings `onnxruntime-node`) | backend | M4 (installed: 4.3.2) |
| `supertest` (dev) | backend | M1 |

## Security and privacy

### Room photos
- EXIF data (including GPS) is removed in the browser before upload.
- Stored in a **private** bucket under `rooms/<userId>/`. Read only through presigned GET URLs that expire after
  10 minutes, issued only to the owner.
- Presigned PUT URLs fix the content type (`image/jpeg` or `image/webp`), maximum size (5 MB after resizing) and the
  server-generated key. They expire after 5 minutes.
- Deleting a design deletes its photo and thumbnail. Photos of designs never saved are removed by a nightly R2
  lifecycle rule (prefix `rooms/tmp/`, 1 day).
- A short privacy notice is shown before the first upload, and the privacy page gets a visualizer section.

### Share links
- Token: 128-bit random, URL-safe. Stored unique and nullable. Revoking sets it to null.
- The public share page shows the rendered image, products and quantities. It never exposes the original photo or the
  owner's name. It is `noindex`.

### Access control

| Resource | Rule |
|---|---|
| Designs | Owner only (`req.user.id === design.userId`); admins cannot read room photos |
| Partner assets | Partner may create assets only for products they have a listing for; may edit only while pending or rejected |
| Asset approval, direct create | `ADMIN` |
| Analytics | Admin: all; partner: only products they list, aggregated, no customer identity |

### AI
- No photos to Gemini. Free text is capped at 300 characters, and the UI warns against personal details.
- Returned ids are validated against the candidate list. Output is shown as plain text (no HTML).
- Rate limits per user. The existing `perUserLimit` needs a configurable message. Public endpoints (events, shared
  designs) need a per-IP limiter. Both are in memory: fine for one backend instance, must move to a shared store if
  the backend scales out.

### Headers (`frontend/next.config.ts`)
- `script-src`: add `'wasm-unsafe-eval'` (ONNX Runtime Web). No `'unsafe-eval'`.
- `img-src` and `connect-src`: add the R2 public texture domain and the R2 S3 endpoint for presigned uploads.
- `worker-src 'self' blob:` already allows the detection worker.
- `Permissions-Policy`: add `xr-spatial-tracking=(self)`. `camera=(self)` already exists.

### Licences
- Written permission to use Probity catalogue imagery as textures (owner: DigiTiles).
- Segmentation model weights: licence checked before launch.
- Fixture models and environment maps: CC0 only, with sources recorded in `documentation/visualizer/credits.md`
  (created when assets are added).

## Performance strategy

| Area | Approach |
|---|---|
| Code size | Visualizer modes loaded with `next/dynamic` (`ssr: false`). Three.js never reaches other pages. The detection model loads only when photo mode starts |
| Model | Weights served from R2 with long cache headers, kept in Cache Storage. Download shows progress. WebGPU when available, otherwise WebAssembly |
| Textures | 1024 px WebP (about 100–250 KB each), mipmaps, anisotropic filtering where supported. Disposed when a product is switched away |
| Scene | One WebGL context per page. Generated geometry, few draw calls. Fixtures under about 50k triangles per room |
| Adaptive quality | drei `PerformanceMonitor`: lowers pixel ratio (down to 1), then shadow resolution, then disables reflections |
| Photo mode | Detection runs on a 1024 px copy; final render at photo resolution only on export |
| Live AR | Tile mesh only; no fixtures. Depth occlusion only if the device offers it |
| Network | Products list cached by TanStack Query; texture URLs immutable (content hash in key) |

Budgets: visualizer route JavaScript before Three.js loads at most about 200 KB gzip; Three.js chunk at most about
350 KB gzip; first 3D frame under 3 s on a mid-range Android over 4G; at least 30 fps.
