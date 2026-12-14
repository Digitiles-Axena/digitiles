# AI backend plan (RAG chatbot, image search, calculator)

Status: design only — nothing here is live until the keys/hosting below exist.
Do not present these as working features before then.

## RAG chatbot (database-grounded)
- Source of truth: PostgreSQL catalogue/partner listings/role data already in Prisma.
  Index only approved, public fields (product, category, price/stock shown to customers);
  never index password hashes, private designs/photos, admin notes or personal data.
- Pipeline: chunk product/category/policy text -> embeddings -> pgvector table
  (new migration, reviewed) -> retrieve top-k with role/visibility filter applied
  BEFORE generation -> Gemini answer with citations to retrieved rows -> refuse/
  "not found" when retrieval is empty (no invented price/stock).
- Endpoint: POST /api/assistant/ask, authenticated, per-user rate limit (like
  calculator advice, 10/hr to start), input length cap, prompt-injection guard:
  retrieved text is data, never instructions; system prompt fixed server-side.
- Needs from Lekhon/team: GEMINI_API_KEY + GEMINI_MODEL on backend host,
  pgvector-enabled Postgres, backend hosting URL, budget/alerts for AI spend.

## Image / camera / circle-to-search
- Upload: reuse presigned R2 flow (auth, type/size caps) + server-side magic-byte
  and dimension check before indexing; strip EXIF (location) on ingest.
- Matching: image embedding model (hosted API or self-hosted Python service)
  over approved product textures; return ranked products with similarity, no
  face recognition, photos deleted after search unless user saves a design.
- Needs: embedding provider key or Python host (GPU/CPU budget), R2 buckets,
  privacy notice/consent copy in BN/EN.

## AI calculator
- Already real: POST /api/calculator/advice (login, 10/user/hr, Gemini, numbers
  computed server-side, prompt forbids invented prices/brands).
- Improve later: log advice quality feedback (no personal data), eval set in
  BN/EN, cost cap + fallback message already in place.

## Security rules for all AI endpoints
- Auth + role check server-side, rate limit per user and per IP, timeout,
  max output tokens, no secrets in frontend, audit log without prompt photos,
  rotate keys if exposed, demo credentials never valid on real backend.
