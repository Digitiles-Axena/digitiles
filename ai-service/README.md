# DigiTiles AI Service (FastAPI / Python)

AI-powered tools per role, separate from the Node/Express backend so Python AI
libraries can grow without touching auth/catalogue.

## Tools by role
- Customer: RAG assistant (citations, refuses without sources), AI calculator
  (engineering estimate + advice), 3D visualizer scene config, Live AR config
  (WebXR in browser), image-search matching.
- Engineer/architect: design brief checklist, calculator, 3D/AR.
- Dealer: ERP forecast + reorder point. Manufacturer: supply plan.
- Transport: fixed per-km quote + trips by load. Skilled worker: job match.
- Pricing model: free first, then subscription (enforce in main backend).

## Honesty
Engines are deterministic/retrieval today. An LLM is only used when a server-side
key is configured; `/health` reports `llm_configured`. No invented prices/stock.
Live AR itself runs in the customer's browser (WebXR immersive-ar + hit-test,
Android Chrome/ARCore, HTTPS); this service cannot render AR server-side.
Fallback is photo mode, then the 3D room.

## Calculator effectiveness review
Kept: net area, pattern wastage, whole tiles/boxes, cost when price supplied.
Removed/avoided as useless or misleading: asking both pieces-per-box AND box
coverage as required (either now works), subtracting door area from floors,
price/cost without a supplied price.
Added real engineering needs: wall openings, skirting length/tiles, adhesive
kg + 20kg bags by trowel notch, grout kg from joint/tile geometry, spacers,
levelling clips for large format, box weight for transport, expansion-joint
and substrate warnings.

## Run locally
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload --port 8000
.venv/bin/python -m pytest -q
```
Frontend: set `NEXT_PUBLIC_AI_SERVICE_URL=http://localhost:8000` locally, or the
deployed AI-service origin in Cloudflare build variables, then redeploy.
Set `FRONTEND_ORIGINS` and `AI_SERVICE_API_KEY` on the server (VPS/hosting).
