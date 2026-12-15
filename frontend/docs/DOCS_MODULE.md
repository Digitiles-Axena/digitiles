# DigiTiles — Live Docs

Connected, AI-powered construction ecosystem for Bangladesh — construction materials and services, especially tiles and professionals.

## Pitch Deck

### Problem

Building a home in Bangladesh means fighting the same fragmented, opaque market at every step.

- Professionals: for small or village home projects, hiring an engineer/architect is unfamiliar and expensive relative to budget (e.g. a 40–50k BDT fee against a 5 lakh BDT budget), and going through a firm loads the customer with that company’s office costs, staff pay, running costs and profit.
- Products: tile and materials buying is showroom-by-showroom, prices are hidden, quality and grade are uncertain, and different dealers charge different rates — a market syndicate with no fixed price.
- Transport: truck/van/pickup providers are scattered, often get no daily customers and have no identity; the same distance is quoted 5,000 BDT by one driver and 8,000 by another — no standard rate, endless bargaining.
- Installation: skilled workers are found informally, with no guarantee the work will be done well or on time.
- Every step is disconnected, so the customer re-starts from zero — and loses time — at design, product, transport, decoration and installation.

### Solution

DigiTiles is a connected, AI-powered construction ecosystem for Bangladesh — construction materials and services, especially tiles and professionals — under one umbrella.

- One journey, first to last: engineer/architect → product → transport → interior/decoration → installation and skilled workers, all inside one platform.
- Direct customer–professional connection with no middleman or company overhead, so a good engineer costs much less; fresher and 3rd/4th-year civil/architecture students get real projects for their CV at a fair price.
- Fixed product rates set by DigiTiles break the market syndicate: dealers sell through the platform on condition of no bad product and no over-rate, and DigiTiles gives the customer security and trust.
- A standard per-kilometre transport rate (set considering fuel and current market prices): providers get identity and customers, customers stop bargaining and stop fearing being cheated.
- Installation by skilled workers with DigiTiles taking responsibility for the work; interior design before or after product purchase.
- AI for every role (see AI Layer), and time saved at every step.

### Why Now

The old market tradition is changing: everything is digitalising, and the new generation buys online and wants to save time.

- People already buy books, clothes and food without seeing them; construction materials and services are the next category to move online — that is where the DigiTiles name and idea started.
- Bangladesh is a young country (median age about 27 in 2025): the generation that will build homes now and in the future is online-dependent and time-conscious.
- AI tooling (chat, vision, calculators, ERP assistants) is now cheap enough to give every role in the chain its own AI solution, free at first, then by subscription.

### Product Demo

Live today on Cloudflare; demo data is labelled demo and planned features are labelled roadmap — nothing is dressed up as finished.

- Live site: digitiles.digitiles-axena.workers.dev (Bengali/English), with ecosystem, marketplace, calculator, visualizer/AR, transport, interior, workers and AI pages.
- AI-readable summary for judges and crawlers: /llms.txt on the live site.
- Judge test accounts for customer, dealer, manager, admin and pending-dealer workspaces are provided in the CloudCamp submission Proof section (credentials are never published on this page).
- This /docs page itself: pitch deck + technical documentation, with admin-controlled visibility and scheduling.

### Market Opportunity

Every home built or renovated needs the whole chain DigiTiles connects; we deliberately publish no unverified market-size numbers.

- Segments in one ecosystem: homeowners/renovators, contractors/builders, architects/civil engineers/designers, tile dealers/distributors, local and foreign manufacturers, transport providers and skilled workers.
- Starting wedge: tiles and professionals — the highest-pain, highest-frequency entry points — then the full materials and services chain.
- Market sizing will be published here only with a cited source; earlier unconfirmed statistics were removed from the live site for credibility.

### Business Model

Commission where DigiTiles creates the transaction, subscription where DigiTiles provides the software, advertising where brands want the traffic.

- Architects/engineers: no commission initially — their customer becomes a DigiTiles materials customer and they suggest buying through DigiTiles; bonding first, commission may be revisited later.
- Product: commission from dealers/manufacturers on sales made through DigiTiles at the fixed set rate.
- Transport: commission auto-deducted at payment from the fixed per-kilometre rate, never asked for separately.
- Installation/skilled workers: a percentage (e.g. 5% or as set) for giving them the work, with DigiTiles responsible for quality.
- Brand advertising/promotion: as traffic and through-platform sales grow, large brands (e.g. RAK/RK Ceramics, Akij Ceramics) can pay for top placement, more suggestions, or banners for a week/month.
- AI/software per role: free at first, then subscription (dealer ERP/billing, professional business tools, and similar).

### Traction

Honest current state — finalist product with a live site, not yet a revenue claim.

- Team Axena is a finalist at CloudCamp Bangladesh’s International AI Builders Congress (26 Dec 2026, DIU Ashulia); final submission saved 15 Dec 2026 (Pre-Judgment 425/425).
- Live bilingual website deployed from GitHub via Cloudflare, including ecosystem/AI-per-role pages, calculator, visualizer/AR surfaces and an admin console frontend.
- Backend (Express/PostgreSQL/Prisma) and a FastAPI AI service exist in the repo and are locally tested; connecting them live needs hosting + keys (see Roadmap). Catalogue/demo data on the live site is demo data until real partners are onboarded.
- No user/revenue numbers are claimed here until they are real and measurable.

### Competition

The alternative today is not one platform — it is the fragmented offline market itself.

- Offline showrooms and informal networks: hidden prices, syndicate rates, no quality guarantee, no connected next step.
- Consulting firms for professionals: capable, but the customer pays the whole company cost structure on top of the engineer.
- Generic marketplaces/e-commerce: sell a product, but do not connect design, transport, interior and installation, and do not fix rates or take responsibility for the work.
- DigiTiles competes by owning the whole journey and the trust layer — fixed rates, verified partners, responsibility — not by listing more tiles.

### Unique Advantage

The ecosystem loop: whoever enters at any step needs every next step, and DigiTiles is already there.

- An architect visit means a building will be built and materials will be needed: design → product → transport → decoration/installation keeps the customer inside DigiTiles from lead to last.
- Trust mechanics competitors do not offer together: fixed product rates breaking the syndicate, fixed per-km transport rate, verified dealers/professionals, installation responsibility.
- AI assigned per role instead of one generic chatbot, designed around each role’s actual work.
- Strict role system: one approved role to start, extra roles only by application/approval, separate public/partner/professional/admin environments.

### Go-To-Market

Start where pain and frequency are highest, then expand along the journey the customer already takes.

- Wedge: tiles + professionals for the young, online, time-saving generation building/renovating homes.
- Supply side: onboard verified dealers/manufacturers with the promise of platform customers at a fixed rate; organise transport providers with identity and steady work; give fresher engineers and skilled workers projects/jobs.
- Trust first: no bad product, no over-rate, no bargaining, responsibility for installation — word of mouth in a market built on being cheated.
- Then: brand advertising and per-role AI subscriptions as traffic and transactions grow.

### Team

Team Axena — five members, led by MD Shahid Hossain Lekhon. Member cards are rendered from docs-content.ts; add photo, role and public email there.

- See the team grid below.

### Vision

Build smarter, live better: the trusted digital market for everything construction in Bangladesh.

- From a tiles marketplace idea to the connected construction ecosystem: every part of construction under one umbrella, with AI helping every role.
- A market with fixed, transparent rates instead of syndicates and bargaining — where customers are not cheated, professionals get work, and small providers get identity.
- Long term: the operating system for construction in Bangladesh, then comparable emerging markets with the same fragmented structure.

## Technical Documentation

### Product Overview

What DigiTiles does, for whom, and the core use cases.

- For customers: find a professional directly, see tiles in a room (3D/AR preview), calculate quantities/cost with AI advice, compare verified dealers at fixed rates, book transport at a per-km rate, get interior help and guaranteed installation.
- For professionals: get projects (including fresher engineers), design AI, quantity estimation, client/billing tools.
- For dealers/manufacturers: platform customers, catalogue/orders, ERP/billing/inventory and supply-chain tools.
- For transport and skilled workers: organised identity, steady jobs, fixed-rate payment with commission auto-deducted.
- For admin (main admin only, plus granted sub-admins): full ecosystem overview, approvals, business analytics.

### Feature Matrix

Honest status per feature: live, beta, locally built, or roadmap. Rendered as a table below.

- See the feature matrix table below.

### Architecture

UI → API → services → database, with a separate AI service. Diagram below.

- Frontend: Next.js (App Router, bn/en locales) on Cloudflare Workers via OpenNext; mock API serves demo journeys until the real backend is connected.
- Backend: Node/Express + PostgreSQL + Prisma, JWT auth, role reloaded from DB per request, backend-enforced permissions.
- AI service: FastAPI/Python (ai-service/) with per-role tools; deterministic/retrieval engines today, LLM only with a server-side key.
- Admin: main admin (only Lekhon) with full overview/analytics; sub-admins receive only granted permissions, never delegable sub-admin management or audit view.

### Data Flow

Input → processing → AI → output → feedback. Diagram below.

- Catalogue/dealer/order data is first-party; the assistant answers from published records with citations and refuses without sources (RAG design).
- Deterministic rules own money: pricing, commission and per-km rates are computed by code, never invented by a model; human approval for money/account actions.
- Feedback loop: orders, ratings, visualizer activity counts and admin analytics feed partner quality and product decisions.

### Technology Stack

Boring, proven tech, clearly separated: frontend / backend / ai-service / documentation.

- Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS, next-intl (bn/en), TanStack Query, Radix UI, Three.js/WebXR for 3D/AR.
- Backend: Node.js, Express, PostgreSQL, Prisma, JWT (HS256), bcrypt, rate limiting, audit log.
- AI: FastAPI/Python service; calculator engineering maths, retrieval assistant, image-match; LLM provider behind a server-side key.
- Infra: GitHub (branch + PR review), Cloudflare Workers deploy from main; backend/AI hosting (VPS) is the next infra step.

### API Documentation

APIs exposed by the backend and AI service, and the auth model. Table below.

- Auth model: JWT bearer, role reloaded from the database on every request so a revoked role stops immediately; one approved role to start, extra roles by application/approval.
- Admin APIs are permission-checked per route; sub-admin permissions are granted only by the main admin.
- AI calculator advice requires login and is rate-limited per user; AI service tools sit behind an API key when deployed.

### Data Layer

First-party data, privacy by design, no training on user data.

- Sources: partner catalogues/listings, professional applications, orders/quotations, visualizer activity counts (anonymous, Do-Not-Track respected).
- Storage: PostgreSQL via Prisma (parameterised queries); images/designs in object storage (R2) with signed links where configured.
- Privacy: retention/deletion rules, exports/backups, no ML training on user data, demo data clearly separated from real partner data.

### AI Layer

AI for every role — free at first, then subscription. Honest build status per tool.

- Customer: AI chatbot (RAG over published catalogue, citations, refuse without sources), AR preview, 3D visualizer, AI calculator advice, image/camera search.
- Engineer/architect/designer: design AI, floor-plan suggestion, material quantity estimation, project/billing tools.
- Dealer: ERP, billing, inventory, stock alerts, sales forecast, customer management. Manufacturer: supply-chain AI, demand forecast, production planning, dealer order tracking.
- Transport: route optimisation, per-km rate calculation, load matching, delivery tracking. Skilled worker: job matching, schedule, payment, work rating.
- Explainability: assistant shows sources; calculator shows its engineering inputs (openings, skirting, adhesive, grout, spacers, weight) instead of a black-box number.

### Product Roadmap

Short / mid / long term, in dependency order.

- Short: connect live backend + AI service (VPS/hosting, keys, env), real partner onboarding replacing demo data, proper 1200×630 share image, loading/SEO polish.
- Mid: real RAG assistant with database, live AR/WebXR hardening, image/circle-to-search models, dealer ERP and per-role AI subscriptions, commission terms in schema and payments.
- Long: brand advertising platform, manufacturer supply-chain depth, expansion beyond tiles into the full materials chain, new markets.

### Performance & Scalability

Fast on Bangladeshi mobile networks first; scale the boring way.

- Edge-deployed frontend (Cloudflare Workers), image optimisation (AVIF/WebP), cached brand assets, short logo intro.
- Known bottleneck: locale layout cookies make pages dynamic; static/ISR is the planned bigger loading fix, balanced against theme/digit preferences.
- Backend: rate limits per surface, in-memory limiter to move to Redis for multi-instance, pgvector for RAG when connected.

### Security

Backend-enforced, fail-closed, audited.

- JWT HS256-only, bcrypt with timing-safe login, login/register rate limits, exact-origin CORS, security headers, weak/demo admin password rejection, demo lockdown in production builds.
- Ownership/IDOR checks on cart/orders/designs/listings; Prisma parameterised queries; auth responses no-store.
- Main/sub-admin model: only one main admin, sub-admins get nothing by default, instant revoke, audit log, secure password change/reset (hashed single-use tokens).
- Remaining hardening: httpOnly cookie session option, upload magic-byte checks, Redis rate limiting, MFA.

### Analytics

Business overview, analysis and analytics in the main-admin console; real data only, no invented numbers.

- KPIs: visits/requests/orders, order value, funnel conversion, approval queues, system health (main admin).
- Commission analytics return null with a note until commission exists in the schema — never fabricated.
- Visualizer activity counts are anonymous per-tab ids; Do Not Track / Global Privacy Control send nothing.

### Team & Contributors

Team Axena builds DigiTiles; contributions go through branch + pull request review.

- Team leader: MD Shahid Hossain Lekhon (main admin). Four further Team Axena members — add names/roles/photos/public emails in docs-content.ts.
- Repo organisation: frontend / backend / ai-service / documentation clearly separated so developers can understand the whole system quickly.

### Changelog

Recent shipped changes (from merged pull requests).

- 2026-12-15: llms.txt live at site root (PR #54); CloudCamp final submission saved (425/425 pre-judgment).
- 2026-12-15: partner orders, order-item status and listing stock (PR #53).
- 2026-12-14/15: ecosystem frontend + brand logo (PR #46), backend security hardening (PR #47), main/sub-admin backend (PR #48) and admin dashboard frontend (PR #49), deploy fix (PR #50), SEO/loading/AI-assistant fixes (PR #51), FastAPI AI service (PR #52).
- 2026-12-16: this live /docs module — pitch deck + technical documentation with admin visibility/scheduling.

### Docs Access Control

Admins control whether /docs is public, and when.

- Toggle: NEXT_PUBLIC_DOCS_ENABLED=false makes /docs show “Not Available” (403-style page) for everyone except admin preview.
- Schedule: NEXT_PUBLIC_DOCS_ENFORCE_SCHEDULE=true limits public access to the window (default June 10 00:00 → June 14 23:59 Asia/Dhaka, next occurrence; override with NEXT_PUBLIC_DOCS_START / NEXT_PUBLIC_DOCS_END / NEXT_PUBLIC_DOCS_YEAR).
- Use cases: judging window, investor preview, restricted showcase period. Changes apply on redeploy; the in-page admin panel previews gate states per browser.
- Full admin publishing (WYSIWYG, draft/publish, versioning) is designed for the main-admin console once the backend is live; content is data-driven today so that migration is mechanical.

## Feature Matrix

| Feature | Status | Note |
|---|---|---|
| Bilingual ecosystem website (bn/en) | Live | Cloudflare Workers, deployed from GitHub main |
| Marketplace / catalogue / dealers | Beta | Demo catalogue data until real partners onboard |
| Tile calculator (engineering maths) | Live | Boxes, openings, skirting, adhesive, grout, spacers, weight |
| AI calculator advice | Built (local) | Backend + FastAPI; needs hosting/key to go live |
| 3D visualizer / photo mode | Beta | Device-dependent; discoverability improving |
| Live AR (WebXR) | Beta | Android Chrome + ARCore; photo/3D fallback elsewhere |
| AI assistant (RAG, citations) | Built (local) | Retrieval engine tested; LLM needs server-side key |
| Image / camera / circle-to-search | Roadmap | Cosine-match prototype in AI service |
| Professional directory + direct connection | Beta | Role application/approval flow in backend |
| Transport per-km estimator | Live | Distance × confirmed standard rate; no invented rate |
| Interior / workers pages | Live | Booking flow is roadmap |
| Main/sub-admin console | Built (local) | Frontend + backend merged; needs live backend + secure admin setup |
| Dealer ERP / manufacturer supply-chain AI | Roadmap | Forecast/reorder tools prototyped in AI service |
| llms.txt for AI judges/crawlers | Live | Site root, PR #54 |
| Live /docs (this page) | Live | Admin toggle + scheduling, search, export |

## API

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/api/auth/login · /register` | Sign in / create account (one approved role to start) | Public, rate-limited |
| GET | `/api/catalogue` | Published products of approved partners | Public, rate-limited |
| POST | `/api/calculator/advice` | AI calculator advice (bn/en) | Login, 10/user/hour |
| POST | `/api/role-applications` | Apply for an additional role | Login |
| GET | `/api/admin/overview · /analytics` | Ecosystem overview, business analytics | Main/sub-admin permission |
| GET/POST | `/api/admin/users · /orders · /listings` | Admin management queues | Granted permission only |
| POST | `/api/admin/sub-admins · /permissions` | Grant/revoke sub-admin permissions | Main admin only |
| GET | `/api/admin/audit-log` | Audit trail | Main admin only (never delegable) |
| POST | `ai-service /v1/calculator/advice` | Engineering calculator + advice | API key when deployed |
| POST | `ai-service /v1/assistant (RAG)` | Catalogue assistant with citations | API key when deployed |
| GET | `ai-service /health · /v1/tools` | Health + per-role tool registry | API key when deployed |

## Team Axena

- **MD Shahid Hossain Lekhon** — Team Leader · Founder, DigiTiles (AXENA)
- **Team Axena member** — Add name, role, photo and public email in docs-content.ts
- **Team Axena member** — Add name, role, photo and public email in docs-content.ts
- **Team Axena member** — Add name, role, photo and public email in docs-content.ts
- **Team Axena member** — Add name, role, photo and public email in docs-content.ts

---

# Implementation notes (live /docs module)

- Routes: `/docs` redirects via locale middleware to `/bn/docs` (default) and `/en/docs`.
- Files: `frontend/src/lib/docs-content.ts` (single content source), `frontend/src/lib/docs-config.ts` (access control), `frontend/src/components/docs/docs-page.tsx` (UI), `frontend/src/app/[locale]/(public)/docs/page.tsx` (route + metadata).
- Access control (production): build env `NEXT_PUBLIC_DOCS_ENABLED`, `NEXT_PUBLIC_DOCS_ENFORCE_SCHEDULE`, `NEXT_PUBLIC_DOCS_START`, `NEXT_PUBLIC_DOCS_END`, `NEXT_PUBLIC_DOCS_YEAR`; redeploy to apply. Default window June 10 00:00 → June 14 23:59 Asia/Dhaka (next occurrence). Scheduling enforcement is OFF by default so docs remain reachable for judging outside the window; turn it on for a restricted showcase/judging window. OFF or outside an enforced window shows a 403-style "Not Available" page.
- Admin panel on the page stores a per-browser override (localStorage) to preview ON/OFF, schedule and preview-bypass instantly. It does not change other visitors. True multi-admin publishing (WYSIWYG editor, section reorder, draft/publish, versioning, live sync from features/users/APIs/events) requires the live backend with main-admin-only write APIs; content is data-driven so that migration is mechanical. Until then, edit `docs-content.ts` via branch + PR.
- UX: sidebar section navigation with anchor links, live search filter, responsive layout, brand colours navy #0B1F44 / teal #0F9D8F / orange #F57C00, existing reversed logo, Markdown download, print/PDF styles, copy shareable link.
- Team grid: uniform 96px circular photo/fallback-avatar cards. Only the leader is named from verified records; add the other Team Axena members' name, role, photo and public email in `TEAM_MEMBERS` (docs-content.ts). Emails are shown only when already public.
- Honesty: no invented traction/market numbers; feature statuses are Live/Beta/Built (local)/Roadmap; demo data labelled demo.
