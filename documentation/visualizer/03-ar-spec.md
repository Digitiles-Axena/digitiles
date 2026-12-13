# 3. AR feature specification

Two different technologies sit behind "see it in your room". They are built and tested separately:

| | A. Live AR (real-time camera) | B. Photo restyle |
|---|---|---|
| Input | Live camera stream with device tracking | One still photo |
| Devices | ARCore-certified Android phones in Chrome | Every device with a browser |
| Surfaces | Floor only | Floor and each visible wall |
| Geometry | From the device's tracking (WebXR hit-test) | Solved from the floor outline in the photo |
| Occlusion | Depth sensing where available | Detection mask (furniture stays in front) |
| Lighting | Light estimation where available | Original photo shading kept |
| Result | Snapshot, which becomes a photo design | Editable design |

## Device support

| Platform | Live AR | Photo restyle | Notes |
|---|---|---|---|
| Android, Chrome, ARCore-certified | Yes | Yes | WebXR `immersive-ar` with `hit-test` |
| Android, other browsers or non-ARCore phones | No | Yes | Message explains, then photo mode |
| iPhone and iPad, any browser | No | Yes | Safari does not support WebXR AR (WebKit confirmed in 2026). All iOS browsers use WebKit |
| Desktop | No | Yes | Upload a photo |

Live AR is detected with `navigator.xr.isSessionSupported('immersive-ar')`. It is never assumed from the user agent.

## A. Live AR

### Session
- Required features: `hit-test`, `local-floor` (or `local`).
- Optional features, used when granted: `dom-overlay` (controls on top of the camera view), `light-estimation`,
  `depth-sensing` (occlusion by real objects), `camera-access` (snapshot of the camera image), `plane-detection`.
- Each optional feature is gated by capability. The experience must work with only the required features.

### Flow
1. The existing capability checks run first: online, secure context (HTTPS), camera permission, WebXR support.
   Each failure has its own message and a button to photo mode.
2. Scanning: a reticle follows hit-test results on horizontal surfaces. The hint says "Move your phone slowly over the
   floor".
3. Marking: the customer taps 3 or more points to outline the floor area. A default 2 m × 2 m patch around the first
   tap is offered as a shortcut.
4. Tiling: a flat mesh on the floor plane uses the shared tile material at true millimetre scale. Product, pattern,
   rotation, grout colour and width change live from the overlay panel.
5. Snapshot: with `camera-access`, the camera image and the rendered tiles are combined into one picture. It is saved
   with the floor outline and camera pose as a photo design (`AR_SNAPSHOT`). Without `camera-access`, the snapshot
   button is hidden and the customer is told to use photo mode for saving.

### Quality rules
- Tiles must not drift more than about 2 cm per metre when the customer walks around the marked area. Otherwise the
  floor is re-anchored to the latest hit-test.
- With `depth-sensing`, real objects (feet, furniture) hide the tiles behind them. Without it, the tiles draw on top
  and a hint suggests clearing the area.
- With `light-estimation`, tile brightness and colour temperature follow the room's light.
- After 20 seconds without a hit-test result, the "No floor found" state appears with tips (more light, textured
  floor, move slowly) and a button to photo mode.

### Why walls are not in live AR v1
Vertical plane detection in WebXR is optional, varies by device and is often missing on blank painted walls, which is
the most common case. Walls are fully supported in photo restyle.

### As built in M6 (live AR)
| Topic | What was built |
|---|---|
| Where | `/visualizer/ar` (also "Live AR" next to the mode tabs on `/visualizer`; `?product=` and `?room=` are passed on). Behind `NEXT_PUBLIC_ENABLE_LIVE_AR` (on unless set to `false`) |
| Checks | On page load: switched off, offline, not HTTPS, then `navigator.xr.isSessionSupported('immersive-ar')`. Never the user agent. Each failure has its own message with "Use a room photo instead" (photo mode, same product and room) and "Use the 3D room". Permission refused and "could not start" are told apart after the tap |
| Session | Plain three.js on the WebXR Device API (three's `WebXRManager`); no AR library was added (`@react-three/xr` was not needed). Required: `hit-test`. Optional: `local-floor` (else `local`), `dom-overlay`, `light-estimation`, `depth-sensing` (CPU, `luminance-alpha` or `float32`), `camera-access`, `anchors`. If the full request fails for a reason other than a refusal, it is retried once with `hit-test` only |
| Scanning | A ring follows the first hit-test result whose surface faces up (within about 25° of level). "Move your phone slowly over the floor"; after 20 s with no floor found: "No floor found" with tips, "Keep scanning" and photo mode |
| Marking | A tap on the camera view (the session's `select`) or "Add point" marks the floor under the ring; controls cancel `beforexrselect`, so tapping them marks nothing. A point within 20 cm of the first, or "Done", closes the outline. Refused with a reason: a point within 10 cm of the last, an edge crossing an earlier one, more than 12 points, an area under 0.1 m². "2 m × 2 m area" closes a square around the ring (or the first point) along the phone's heading. Undo and Start over |
| Tiling | The outline is triangulated into a flat mesh with the shared tile material, true millimetre scale, the tiles' first axis along the first edge. The overlay has the same tile, pattern, direction, grout, rotation and shift controls as the 3D room, and the boxes and cost for the marked area (same calculator) |
| Staying put | With `anchors`, an anchor is made at the first point and the floor follows it as tracking improves. Hit-tests inside the outline that disagree with the floor height by more than 2 cm per metre of distance (at least 2 cm) move the floor to them |
| Light | With `light-estimation`: three's `XREstimatedLight` (light probe, main light and reflections) replaces the fixed lights once estimates arrive |
| Occlusion | With CPU `depth-sensing`: the depth map (metres) goes into the tile material, which hides the tiles where something real is nearer (soft 4 cm edge). Without it, the overlay says the tiles are drawn over everything. GPU-only depth (headsets) is not requested |
| Snapshot | With `camera-access`: "Take a picture" reads the camera image and draws the tiles over it with the same camera (at most 2048 px). The customer can download it (with the caption naming the tile, as in photo mode) or save it. Without `camera-access` the button is hidden and the overlay points to photo mode |
| Saving | Signed in: saved as a design of mode `ar` (`AR_SNAPSHOT`) that is a photo design: the camera image is the photo, the picture with tiles is the rendered image. Photo mode's marks are worked out from tracking: a square on the marked floor along the tile axes, as large as fits in the picture (at least 20 cm, centred within 5 m), projected as the floor corners, its side as the known length, the lens from the projection, the outline projected and cut to the picture. The pattern offset is moved to photo mode's origin (`domain/ar.ts`, unit-tested: the photo solve gives the same floor coordinates within 2 mm, and every pattern lines up). It reopens in photo mode at the tiles step |
| Privacy | The camera view stays on the phone. Only a saved picture is uploaded, through the same private storage as photo designs |
| Tested | Unit tests for the AR maths and the capability and session logic. End-to-end tests in desktop Chrome with a stand-in WebXR runtime (`tests/e2e/fake-webxr.ts`): no AR, refused permission, scan → mark → tiles → controls → exit, patch, and picture → save → reopen in photo mode. **Not yet tested on a real ARCore phone** |
| Not yet | Device testing on two ARCore phones (M8 device matrix): tracking drift, light estimation, depth occlusion and the camera image's orientation on real hardware are unverified. Walls (v1 is floor only). Plane detection is requested nowhere (hit-test is enough) |

## B. Photo restyle

### Input
- Camera capture (`<input type="file" accept="image/*" capture="environment">`) or upload. JPEG, PNG or WebP up to
  10 MB (existing `UPLOAD_LIMITS`).
- The browser redraws the image on a canvas and saves it as JPEG with the long side at most 2048 px. This removes
  EXIF data, including GPS location, before anything is uploaded.
- The EXIF focal length is read before it is removed and kept as a number only, to help the camera solve.

### Surface detection (AI suggests, customer adjusts)
1. A segmentation model (SAM family, point prompts) loads in a Web Worker the first time photo mode is used. Weights
   are cached in the browser.
2. Automatic seed points: lower-centre of the image for the floor; left, centre and right upper bands for walls.
   The model returns masks. The masks become polygons, and the floor polygon is simplified to four corners
   (a rectangle on the real floor).
3. The customer can drag corners, tap inside an area to add it, tap with "remove" to cut out an object (rug,
   cabinet), or switch to fully manual corners.
4. Fallback order: in-browser model, then server model (if the phone is too slow or memory is low), then manual
   corners. Manual corners work offline. (As built, the server fallback receives the photo in the request instead
   of from R2; see "As built in M4".)

### Camera solve and scale
- The four floor corners are treated as a rectangle on the real floor. From them the camera position, direction and
  focal length are solved. The EXIF focal length is used when known, otherwise a typical phone field of view.
- Walls are vertical planes that stand on the floor edges.
- Scale: the customer enters one known length (an edge of the floor rectangle or a wall width). If the room
  dimensions are known, they are used as the default. Without a scale, the tile size would be a guess, so the scale
  step cannot be skipped.
- A light grid preview helps the customer see whether the perspective is right before tiles are applied.

### Rendering
- Each surface is rendered with the shared tile material, clipped by its mask, so objects in front stay visible.
- **Lighting transfer:** the photo's large-scale brightness (blurred luminance) is multiplied onto the tiles. Shadows
  and light falloff stay where they were. A soft highlight is added for glossy finishes.
- The result is a full-resolution image the same size as the uploaded photo.

### Edge cases
| Case | Behaviour |
|---|---|
| Very dark or blurry photo | Warning before detection, with tips. The customer can continue |
| Floor mostly covered | Detection likely fails, so manual corners are offered straight away |
| Curved or open-plan rooms | Only flat, rectangular surfaces are supported. The customer can outline part of a floor |
| Portrait vs landscape | Both supported |
| Model download blocked or too slow | Server fallback, then manual corners |

### As built in M3 (manual marking; AI detection is M4)
| Topic | What was built |
|---|---|
| Where | `/visualizer?mode=photo` ("Your room photo" tab next to "Room model"). Four steps: photo, floor corners, size, tiles. `?product=`, `?room=` and `?l=` (feet, offered as the far edge's length) work as in the 3D room; a wall product is shown on the back wall |
| Input | "Take a photo" (`capture="environment"`) or "Choose a photo"; JPEG, PNG or WebP up to 10 MB. Redrawn as JPEG (quality 0.9, long side ≤ 2048 px), so all metadata is dropped. Only EXIF tag 0xA405 (35 mm-equivalent focal length) is read first. The photo never leaves the device in M3 (saving is M5) |
| Checks | Dark (mean brightness) and blurred (variance of the Laplacian) photos get a warning; the customer can carry on |
| Lens | EXIF when present. Otherwise **estimated from the corners** (the focal length at which the four corners fit a rectangle best); views where that cannot be told, such as square-on views of the back wall, fall back to a 26 mm main camera. The customer can pick ultra-wide (13 mm), main (26 mm) or zoom (52 mm). A warning shows when the corners fit a rectangle poorly with the chosen lens |
| Camera solve | `src/domain/pose.ts`: homography from the unit square, K⁻¹H, nearest orthonormal axes (split evenly), camera in front and above the floor. Principal point at the image centre, square pixels. Unit-tested with synthetic cameras (exact recovery, turned rectangles, portrait, reversed corner order, bad lens) |
| Grid preview | Square cells (⅛ of the far edge) drawn through the solved camera, so a wrong lens shows up as cells that are not square |
| Scale | Required: pick an edge of the rectangle and enter its length (ft or m, 0.2 to 20 m). Tiles appear only after this |
| Surfaces | Floor, back wall, right wall, left wall (the room's ids `floor`, `wall-0`, `wall-1`, `wall-3`). Walls stand on the rectangle's edges by default; their two foot points can be moved. Default outlines: the floor rectangle stretched towards the camera, walls 2.7 m high. Outlines are editable polygons (drag, add a point on an edge's middle handle, remove the selected point, reset); self-crossing outlines are refused |
| Clipping | Outlines are cut below each plane's horizon (40 m depth limit) and mapped onto the plane; walls keep only the part above the floor line and under the tiled height. The tiled polygon is triangulated and drawn with the shared tile material, so anything outside the outline (furniture, the window) stays as in the photo |
| Lighting transfer | Blurred linear luminance (256 px map, ~3% radius) divided by the surface's mean inside its outline, clamped to 0.12–1.4, plus a half-strength exposure match and a soft highlight on glossy finishes. "Photo light and shadow" slider (default 80%) |
| Output | Before/after slider. "Download image": the photo size, plus a caption band with "DigiTiles · actual product textures" (or "some tiles are illustrations, not product photos") and each surface's product name and size |
| Quantities | Area of each tiled polygon in m², through the same calculator maths as the 3D room (`surfaceQuantities` now takes measured areas), with a note that photo measurements are approximate. RFQ link as in the 3D room |
| Not yet | Saving and sharing photo designs (M5), AI detection (M4), a magnifier while dragging corners on phones, holes in outlines (furniture can be cut out by adding points) |

### As built in M4 (AI detection)
| Topic | What was built |
|---|---|
| Model | **SAM 2.1 tiny** (`onnx-community/sam2.1-hiera-tiny-ONNX`, pinned to revision `b9034919…`; **Apache-2.0**, checked for the conversion, Meta's `facebook/sam2.1-hiera-tiny` weights and the SAM 2 code). 8-bit weights: image encoder 52.6 MB, prompt decoder 8.7 MB. Runs through `@huggingface/transformers` 4.3.2 on ONNX Runtime Web (WebAssembly, SIMD, threads when the page is cross-origin isolated, otherwise one thread). The code also runs SlimSAM (`Xenova/slimsam-77-uniform`, Apache-2.0, 13.8 MB), chosen first for its small download, but it needed 3.6 GB of memory in Chrome while reading a photo (1.2 GB for SAM 2.1 tiny), far more than phones can spare. The model is set with `NEXT_PUBLIC_SEG_MODEL` and `NEXT_PUBLIC_SEG_MODEL_REVISION` |
| Where it runs | A module Web Worker (`components/visualizer/detect/segment.worker.ts`), started only when the customer presses "Find floor and walls". The model comes from huggingface.co and the runtime (`ort-wasm-simd-threaded`, 2.7 MB compressed) from jsDelivr; both are cached by the browser and both hosts can be replaced (`NEXT_PUBLIC_SEG_MODEL_HOST`, `NEXT_PUBLIC_SEG_WASM_BASE`). The page says "about 64 MB the first time" and shows download progress. The photo stays on the device |
| Prompts | Floor: five positive points along the bottom of the photo. Walls: three positive points in the upper bands and one negative point at the bottom. Each floor seed is also sent alone, to notice a floor mask that takes in furniture (a bed, a rug); each set gives three candidate masks |
| Picking a mask | The model's own scores are all close to 1, so the candidate is chosen by **stability** (share of confident pixels among likely ones) times score, among candidates with a sensible size (2–90% of the photo) that cover most positive points, avoid the negative ones and, for the floor, sit in the lower half. Small specks are removed and pinholes filled |
| Corners from the mask | The floor's top edge (highest floor pixel per column, so furniture standing on the floor does not cut it) is split into one to three straight runs. If the middle run of three is not the flattest, it is a step in one wall line (furniture against the wall) and is joined to its neighbour. Three runs (left wall, back wall, right wall): the side lines meet at the depth vanishing point and the back line's vanishing point follows from the lens. Two runs (a corner of the room): the phone is assumed upright, and the horizon is solved so the two wall lines are at right angles. A rectangle is built on those lines and checked (inside the photo, convex, fits the camera model). One run or none: no suggestion. The customer is always asked to check the corners |
| Lens | EXIF focal length when present, otherwise 26 mm. In a corner view the lens cannot be told from the floor alone, so the grid preview stays the check |
| Masks in rendering | The floor mask and one mask for all walls are uploaded as textures; each tile layer is drawn only where its mask is set (soft edge), inside its outline. With a floor mask, the floor outline is the whole photo below the horizon, so furniture is cut out by the mask, not by hand. Measured areas and the lighting reference use the masked part only |
| Refining | On the tiles step: "Add area" and "Remove area" tap tools per surface (floor or walls), with a tinted preview of the detected area. Each tap re-runs the model with all earlier points; a tap overrules nearby points of the other kind, including the seeds. If no candidate respects the points, the area stays as it was and the page says so. "Clear detected area" goes back to outlines |
| Memory | Reading a photo is the expensive part (the encoder only accepts 1024 × 1024 input). ONNX Runtime's memory arena is turned off (with it, memory grew in doubling steps), and after detection the page keeps the photo's embedding (about 17 MB for SAM 2.1) and **ends the worker**, so the tab drops back from the 1.2 GB peak to about 350 MB. Taps then run in a fresh worker that only decodes. Phones that report less than 4 GB of RAM (`navigator.deviceMemory`) skip on-device detection |
| Fallbacks | Device detection fails (no WebAssembly, too little memory, download blocked, more than 45 s without progress, more than 60 s on one photo): the page offers **server detection** (signed in only), then manual corners. Manual corners always work. In mock mode server detection answers "not available in the demo" |
| Server fallback | `POST /api/visualizer/segment` on the Express backend runs the same model on the CPU (off unless `SEGMENT_FALLBACK=on`). The browser sends the photo at 1024 px as the request body; the server decodes it in memory, answers with run-length-encoded masks and keeps nothing. One photo at a time, three waiting at most, 20 per user per hour |
| Measured (synthetic room, desktop Chrome, first visit) | About 17 s from the button to suggested corners, download included; 1.4 s for a second run on the same photo; 0.4–1.7 s per tap (the first tap starts a fresh worker). Peak memory of the tab 1.2 GB, 350 MB after detection. Server (Node, same model): about 2–3 s per photo, peak 0.8 GB, 61 KB answer |
| Not yet | Measurements on mid-range Android phones (M8 device matrix), serving the model and runtime from our own R2 bucket, a magnifier for taps |

## Controls (both modes)

| Control | Values |
|---|---|
| Product | Visualizer-ready products, filtered by surface (floor or wall) |
| Pattern | Straight, brick 1/2, brick 1/3, diagonal 45°, herringbone (rectangular tiles only) |
| Rotation | 0° and 90° (plus 45° through the diagonal pattern) |
| Grout colour | White, light grey, grey, charcoal, black, beige |
| Grout width | 1, 2, 3, 5 mm |
| Pattern offset | Drag to shift the starting line |
| Compare | Before/after slider; compare up to 3 saved designs |

## Save and share

- **Save** (signed in): original photo (private), surfaces, camera solve, products and settings, plus a rendered
  thumbnail. Reopening restores everything for editing.
- **Download:** rendered image with a small "DigiTiles: actual product textures" caption and the product names.
- **Share link:** unlisted and revocable. It shows the rendered image and product list, **not the original photo**,
  plus "Try these tiles in your room".
- **Mock mode:** designs are kept in the browser's local storage.

### As built in M5 (save, share, compare)

- **Saving** needs a signed-in user (any role). The "Save and share" card (3D room and photo mode) takes a name and
  saves; a design that was opened offers "Save changes" and "Save as a new design". Each save uploads a rendered
  picture (JPEG, at most 1600 px): the 3D view as shown, or for photo designs the photo with the tiles and the same
  caption as the download (product names, "Illustration" where a texture is not the real product). Photo designs also
  upload the photo itself, once per new design, so deleting one design never removes another's photo. The photo is
  the re-encoded JPEG from photo mode (no metadata).
- **Stored:** room spec and lighting; each surface's tile settings with the boxes and area shown at save time; for
  photos the lens, floor corners, scale, wall lines, outlines and detected masks (run-length encoded) and the points
  that produced them. Reopening (`/visualizer?design=<id>`, or "Open" in My designs) restores the editor at the tiles
  step; the saved photo is fetched with a short-lived link and prepared again in the browser.
- **Share link:** `/<locale>/visualizer/d/<token>`, 128-bit token, `noindex` and `no-referrer`. It shows the rendered
  picture, the tiles with their surfaces and boxes, and "Try these tiles in your room" (opens the visualizer with the
  first product and the same room type). It never shows the room photo, the photo marks or the owner; image keys use
  a keyed hash of the user id, not the id. "Stop sharing" ends the link at once; sharing again makes a new link.
- **My designs** (`/account/designs`): picture, name, mode, room, tile count, date, shared state; open, share/stop,
  delete (with confirmation; deletes the photo and picture too). Up to three can be picked for **Compare**
  (`/account/designs/compare?ids=…`): pictures side by side with tiles, surfaces, boxes and an estimate at today's
  lowest listed prices (tiles without an online price are left out and say so).
- **Mock mode:** designs in local storage, images in IndexedDB, so a share link only opens in the same browser.
