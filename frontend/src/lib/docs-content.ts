/**
 * Single source of truth for the live /docs module: YC-style pitch deck +
 * technical documentation. Edit content here; the page, search, Markdown
 * export and print view all render from this data.
 *
 * Honesty rules (Lekhon, 2026-12-14): no invented traction/market numbers,
 * planned features are labelled roadmap, demo data is labelled demo.
 */
export type DocsGroup = 'pitch' | 'technical';

export interface DocsSection {
  id: string;
  group: DocsGroup;
  title: string;
  summary: string;
  bullets: string[];
}

export const DOCS_SECTIONS: DocsSection[] = [
  // ── YC-style pitch deck ────────────────────────────────────────────────
  {
    id: 'problem', group: 'pitch', title: 'Problem',
    summary: 'Building a home in Bangladesh means fighting the same fragmented, opaque market at every step.',
    bullets: [
      'Professionals: for small or village home projects, hiring an engineer/architect is unfamiliar and expensive relative to budget (e.g. a 40–50k BDT fee against a 5 lakh BDT budget), and going through a firm loads the customer with that company\u2019s office costs, staff pay, running costs and profit.',
      'Products: tile and materials buying is showroom-by-showroom, prices are hidden, quality and grade are uncertain, and different dealers charge different rates — a market syndicate with no fixed price.',
      'Transport: truck/van/pickup providers are scattered, often get no daily customers and have no identity; the same distance is quoted 5,000 BDT by one driver and 8,000 by another — no standard rate, endless bargaining.',
      'Installation: skilled workers are found informally, with no guarantee the work will be done well or on time.',
      'Every step is disconnected, so the customer re-starts from zero — and loses time — at design, product, transport, decoration and installation.',
    ],
  },
  {
    id: 'solution', group: 'pitch', title: 'Solution',
    summary: 'DigiTiles is a connected, AI-powered construction ecosystem for Bangladesh — construction materials and services, especially tiles and professionals — under one umbrella.',
    bullets: [
      'One journey, first to last: engineer/architect \u2192 product \u2192 transport \u2192 interior/decoration \u2192 installation and skilled workers, all inside one platform.',
      'Direct customer\u2013professional connection with no middleman or company overhead, so a good engineer costs much less; fresher and 3rd/4th-year civil/architecture students get real projects for their CV at a fair price.',
      'Fixed product rates set by DigiTiles break the market syndicate: dealers sell through the platform on condition of no bad product and no over-rate, and DigiTiles gives the customer security and trust.',
      'A standard per-kilometre transport rate (set considering fuel and current market prices): providers get identity and customers, customers stop bargaining and stop fearing being cheated.',
      'Installation by skilled workers with DigiTiles taking responsibility for the work; interior design before or after product purchase.',
      'AI for every role (see AI Layer), and time saved at every step.',
    ],
  },
  {
    id: 'why-now', group: 'pitch', title: 'Why Now',
    summary: 'The old market tradition is changing: everything is digitalising, and the new generation buys online and wants to save time.',
    bullets: [
      'People already buy books, clothes and food without seeing them; construction materials and services are the next category to move online — that is where the DigiTiles name and idea started.',
      'Bangladesh is a young country (median age about 27 in 2025): the generation that will build homes now and in the future is online-dependent and time-conscious.',
      'AI tooling (chat, vision, calculators, ERP assistants) is now cheap enough to give every role in the chain its own AI solution, free at first, then by subscription.',
    ],
  },
  {
    id: 'product-demo', group: 'pitch', title: 'Product Demo',
    summary: 'Live today on Cloudflare; demo data is labelled demo and planned features are labelled roadmap — nothing is dressed up as finished.',
    bullets: [
      'Live site: digitiles.digitiles-axena.workers.dev (Bengali/English), with ecosystem, marketplace, calculator, visualizer/AR, transport, interior, workers and AI pages.',
      'AI-readable summary for judges and crawlers: /llms.txt on the live site.',
      'Judge test accounts for customer, dealer, manager, admin and pending-dealer workspaces are provided in the CloudCamp submission Proof section (credentials are never published on this page).',
      'This /docs page itself: pitch deck + technical documentation, with admin-controlled visibility and scheduling.',
    ],
  },
  {
    id: 'market', group: 'pitch', title: 'Market Opportunity',
    summary: 'Every home built or renovated needs the whole chain DigiTiles connects; we deliberately publish no unverified market-size numbers.',
    bullets: [
      'Segments in one ecosystem: homeowners/renovators, contractors/builders, architects/civil engineers/designers, tile dealers/distributors, local and foreign manufacturers, transport providers and skilled workers.',
      'Starting wedge: tiles and professionals — the highest-pain, highest-frequency entry points — then the full materials and services chain.',
      'Market sizing will be published here only with a cited source; earlier unconfirmed statistics were removed from the live site for credibility.',
    ],
  },
  {
    id: 'business-model', group: 'pitch', title: 'Business Model',
    summary: 'Commission where DigiTiles creates the transaction, subscription where DigiTiles provides the software, advertising where brands want the traffic.',
    bullets: [
      'Architects/engineers: no commission initially — their customer becomes a DigiTiles materials customer and they suggest buying through DigiTiles; bonding first, commission may be revisited later.',
      'Product: commission from dealers/manufacturers on sales made through DigiTiles at the fixed set rate.',
      'Transport: commission auto-deducted at payment from the fixed per-kilometre rate, never asked for separately.',
      'Installation/skilled workers: a percentage (e.g. 5% or as set) for giving them the work, with DigiTiles responsible for quality.',
      'Brand advertising/promotion: as traffic and through-platform sales grow, large brands (e.g. RAK/RK Ceramics, Akij Ceramics) can pay for top placement, more suggestions, or banners for a week/month.',
      'AI/software per role: free at first, then subscription (dealer ERP/billing, professional business tools, and similar).',
    ],
  },
  {
    id: 'traction', group: 'pitch', title: 'Traction',
    summary: 'Honest current state — finalist product with a live site, not yet a revenue claim.',
    bullets: [
      'Team Axena is a finalist at CloudCamp Bangladesh\u2019s International AI Builders Congress (26 Dec 2026, DIU Ashulia); final submission saved 15 Dec 2026 (Pre-Judgment 425/425).',
      'Live bilingual website deployed from GitHub via Cloudflare, including ecosystem/AI-per-role pages, calculator, visualizer/AR surfaces and an admin console frontend.',
      'Backend (Express/PostgreSQL/Prisma) and a FastAPI AI service exist in the repo and are locally tested; connecting them live needs hosting + keys (see Roadmap). Catalogue/demo data on the live site is demo data until real partners are onboarded.',
      'No user/revenue numbers are claimed here until they are real and measurable.',
    ],
  },
  {
    id: 'competition', group: 'pitch', title: 'Competition',
    summary: 'The alternative today is not one platform — it is the fragmented offline market itself.',
    bullets: [
      'Offline showrooms and informal networks: hidden prices, syndicate rates, no quality guarantee, no connected next step.',
      'Consulting firms for professionals: capable, but the customer pays the whole company cost structure on top of the engineer.',
      'Generic marketplaces/e-commerce: sell a product, but do not connect design, transport, interior and installation, and do not fix rates or take responsibility for the work.',
      'DigiTiles competes by owning the whole journey and the trust layer — fixed rates, verified partners, responsibility — not by listing more tiles.',
    ],
  },
  {
    id: 'unique-advantage', group: 'pitch', title: 'Unique Advantage',
    summary: 'The ecosystem loop: whoever enters at any step needs every next step, and DigiTiles is already there.',
    bullets: [
      'An architect visit means a building will be built and materials will be needed: design \u2192 product \u2192 transport \u2192 decoration/installation keeps the customer inside DigiTiles from lead to last.',
      'Trust mechanics competitors do not offer together: fixed product rates breaking the syndicate, fixed per-km transport rate, verified dealers/professionals, installation responsibility.',
      'AI assigned per role instead of one generic chatbot, designed around each role\u2019s actual work.',
      'Strict role system: one approved role to start, extra roles only by application/approval, separate public/partner/professional/admin environments.',
    ],
  },
  {
    id: 'go-to-market', group: 'pitch', title: 'Go-To-Market',
    summary: 'Start where pain and frequency are highest, then expand along the journey the customer already takes.',
    bullets: [
      'Wedge: tiles + professionals for the young, online, time-saving generation building/renovating homes.',
      'Supply side: onboard verified dealers/manufacturers with the promise of platform customers at a fixed rate; organise transport providers with identity and steady work; give fresher engineers and skilled workers projects/jobs.',
      'Trust first: no bad product, no over-rate, no bargaining, responsibility for installation — word of mouth in a market built on being cheated.',
      'Then: brand advertising and per-role AI subscriptions as traffic and transactions grow.',
    ],
  },
  {
    id: 'team', group: 'pitch', title: 'Team',
    summary: 'Team Axena — five members, led by MD Shahid Hossain Lekhon. Member cards are rendered from docs-content.ts; add photo, role and public email there.',
    bullets: ['See the team grid below.'],
  },
  {
    id: 'vision', group: 'pitch', title: 'Vision',
    summary: 'Build smarter, live better: the trusted digital market for everything construction in Bangladesh.',
    bullets: [
      'From a tiles marketplace idea to the connected construction ecosystem: every part of construction under one umbrella, with AI helping every role.',
      'A market with fixed, transparent rates instead of syndicates and bargaining — where customers are not cheated, professionals get work, and small providers get identity.',
      'Long term: the operating system for construction in Bangladesh, then comparable emerging markets with the same fragmented structure.',
    ],
  },

  // ── Technical documentation ────────────────────────────────────────────
  {
    id: 'product-overview', group: 'technical', title: 'Product Overview',
    summary: 'What DigiTiles does, for whom, and the core use cases.',
    bullets: [
      'For customers: find a professional directly, see tiles in a room (3D/AR preview), calculate quantities/cost with AI advice, compare verified dealers at fixed rates, book transport at a per-km rate, get interior help and guaranteed installation.',
      'For professionals: get projects (including fresher engineers), design AI, quantity estimation, client/billing tools.',
      'For dealers/manufacturers: platform customers, catalogue/orders, ERP/billing/inventory and supply-chain tools.',
      'For transport and skilled workers: organised identity, steady jobs, fixed-rate payment with commission auto-deducted.',
      'For admin (main admin only, plus granted sub-admins): full ecosystem overview, approvals, business analytics.',
    ],
  },
  {
    id: 'feature-matrix', group: 'technical', title: 'Feature Matrix',
    summary: 'Honest status per feature: live, beta, locally built, or roadmap. Rendered as a table below.',
    bullets: ['See the feature matrix table below.'],
  },
  {
    id: 'architecture', group: 'technical', title: 'Architecture',
    summary: 'UI \u2192 API \u2192 services \u2192 database, with a separate AI service. Diagram below.',
    bullets: [
      'Frontend: Next.js (App Router, bn/en locales) on Cloudflare Workers via OpenNext; mock API serves demo journeys until the real backend is connected.',
      'Backend: Node/Express + PostgreSQL + Prisma, JWT auth, role reloaded from DB per request, backend-enforced permissions.',
      'AI service: FastAPI/Python (ai-service/) with per-role tools; deterministic/retrieval engines today, LLM only with a server-side key.',
      'Admin: main admin (only Lekhon) with full overview/analytics; sub-admins receive only granted permissions, never delegable sub-admin management or audit view.',
    ],
  },
  {
    id: 'data-flow', group: 'technical', title: 'Data Flow',
    summary: 'Input \u2192 processing \u2192 AI \u2192 output \u2192 feedback. Diagram below.',
    bullets: [
      'Catalogue/dealer/order data is first-party; the assistant answers from published records with citations and refuses without sources (RAG design).',
      'Deterministic rules own money: pricing, commission and per-km rates are computed by code, never invented by a model; human approval for money/account actions.',
      'Feedback loop: orders, ratings, visualizer activity counts and admin analytics feed partner quality and product decisions.',
    ],
  },
  {
    id: 'tech-stack', group: 'technical', title: 'Technology Stack',
    summary: 'Boring, proven tech, clearly separated: frontend / backend / ai-service / documentation.',
    bullets: [
      'Frontend: Next.js 15, React 19, TypeScript, Tailwind CSS, next-intl (bn/en), TanStack Query, Radix UI, Three.js/WebXR for 3D/AR.',
      'Backend: Node.js, Express, PostgreSQL, Prisma, JWT (HS256), bcrypt, rate limiting, audit log.',
      'AI: FastAPI/Python service; calculator engineering maths, retrieval assistant, image-match; LLM provider behind a server-side key.',
      'Infra: GitHub (branch + PR review), Cloudflare Workers deploy from main; backend/AI hosting (VPS) is the next infra step.',
    ],
  },
  {
    id: 'api-docs', group: 'technical', title: 'API Documentation',
    summary: 'APIs exposed by the backend and AI service, and the auth model. Table below.',
    bullets: [
      'Auth model: JWT bearer, role reloaded from the database on every request so a revoked role stops immediately; one approved role to start, extra roles by application/approval.',
      'Admin APIs are permission-checked per route; sub-admin permissions are granted only by the main admin.',
      'AI calculator advice requires login and is rate-limited per user; AI service tools sit behind an API key when deployed.',
    ],
  },
  {
    id: 'data-layer', group: 'technical', title: 'Data Layer',
    summary: 'First-party data, privacy by design, no training on user data.',
    bullets: [
      'Sources: partner catalogues/listings, professional applications, orders/quotations, visualizer activity counts (anonymous, Do-Not-Track respected).',
      'Storage: PostgreSQL via Prisma (parameterised queries); images/designs in object storage (R2) with signed links where configured.',
      'Privacy: retention/deletion rules, exports/backups, no ML training on user data, demo data clearly separated from real partner data.',
    ],
  },
  {
    id: 'ai-layer', group: 'technical', title: 'AI Layer',
    summary: 'AI for every role — free at first, then subscription. Honest build status per tool.',
    bullets: [
      'Customer: AI chatbot (RAG over published catalogue, citations, refuse without sources), AR preview, 3D visualizer, AI calculator advice, image/camera search.',
      'Engineer/architect/designer: design AI, floor-plan suggestion, material quantity estimation, project/billing tools.',
      'Dealer: ERP, billing, inventory, stock alerts, sales forecast, customer management. Manufacturer: supply-chain AI, demand forecast, production planning, dealer order tracking.',
      'Transport: route optimisation, per-km rate calculation, load matching, delivery tracking. Skilled worker: job matching, schedule, payment, work rating.',
      'Explainability: assistant shows sources; calculator shows its engineering inputs (openings, skirting, adhesive, grout, spacers, weight) instead of a black-box number.',
    ],
  },
  {
    id: 'roadmap', group: 'technical', title: 'Product Roadmap',
    summary: 'Short / mid / long term, in dependency order.',
    bullets: [
      'Short: connect live backend + AI service (VPS/hosting, keys, env), real partner onboarding replacing demo data, proper 1200\u00d7630 share image, loading/SEO polish.',
      'Mid: real RAG assistant with database, live AR/WebXR hardening, image/circle-to-search models, dealer ERP and per-role AI subscriptions, commission terms in schema and payments.',
      'Long: brand advertising platform, manufacturer supply-chain depth, expansion beyond tiles into the full materials chain, new markets.',
    ],
  },
  {
    id: 'performance', group: 'technical', title: 'Performance & Scalability',
    summary: 'Fast on Bangladeshi mobile networks first; scale the boring way.',
    bullets: [
      'Edge-deployed frontend (Cloudflare Workers), image optimisation (AVIF/WebP), cached brand assets, short logo intro.',
      'Known bottleneck: locale layout cookies make pages dynamic; static/ISR is the planned bigger loading fix, balanced against theme/digit preferences.',
      'Backend: rate limits per surface, in-memory limiter to move to Redis for multi-instance, pgvector for RAG when connected.',
    ],
  },
  {
    id: 'security', group: 'technical', title: 'Security',
    summary: 'Backend-enforced, fail-closed, audited.',
    bullets: [
      'JWT HS256-only, bcrypt with timing-safe login, login/register rate limits, exact-origin CORS, security headers, weak/demo admin password rejection, demo lockdown in production builds.',
      'Ownership/IDOR checks on cart/orders/designs/listings; Prisma parameterised queries; auth responses no-store.',
      'Main/sub-admin model: only one main admin, sub-admins get nothing by default, instant revoke, audit log, secure password change/reset (hashed single-use tokens).',
      'Remaining hardening: httpOnly cookie session option, upload magic-byte checks, Redis rate limiting, MFA.',
    ],
  },
  {
    id: 'analytics', group: 'technical', title: 'Analytics',
    summary: 'Business overview, analysis and analytics in the main-admin console; real data only, no invented numbers.',
    bullets: [
      'KPIs: visits/requests/orders, order value, funnel conversion, approval queues, system health (main admin).',
      'Commission analytics return null with a note until commission exists in the schema — never fabricated.',
      'Visualizer activity counts are anonymous per-tab ids; Do Not Track / Global Privacy Control send nothing.',
    ],
  },
  {
    id: 'team-contributors', group: 'technical', title: 'Team & Contributors',
    summary: 'Team Axena builds DigiTiles; contributions go through branch + pull request review.',
    bullets: [
      'Team leader: MD Shahid Hossain Lekhon (main admin). Four further Team Axena members — add names/roles/photos/public emails in docs-content.ts.',
      'Repo organisation: frontend / backend / ai-service / documentation clearly separated so developers can understand the whole system quickly.',
    ],
  },
  {
    id: 'changelog', group: 'technical', title: 'Changelog',
    summary: 'Recent shipped changes (from merged pull requests).',
    bullets: [
      '2026-12-15: llms.txt live at site root (PR #54); CloudCamp final submission saved (425/425 pre-judgment).',
      '2026-12-15: partner orders, order-item status and listing stock (PR #53).',
      '2026-12-14/15: ecosystem frontend + brand logo (PR #46), backend security hardening (PR #47), main/sub-admin backend (PR #48) and admin dashboard frontend (PR #49), deploy fix (PR #50), SEO/loading/AI-assistant fixes (PR #51), FastAPI AI service (PR #52).',
      '2026-12-16: this live /docs module — pitch deck + technical documentation with admin visibility/scheduling.',
    ],
  },
  {
    id: 'access-control', group: 'technical', title: 'Docs Access Control',
    summary: 'Admins control whether /docs is public, and when.',
    bullets: [
      'Toggle: NEXT_PUBLIC_DOCS_ENABLED=false makes /docs show “Not Available” (403-style page) for everyone except admin preview.',
      'Schedule: NEXT_PUBLIC_DOCS_ENFORCE_SCHEDULE=true limits public access to the window (default June 10 00:00 \u2192 June 14 23:59 Asia/Dhaka, next occurrence; override with NEXT_PUBLIC_DOCS_START / NEXT_PUBLIC_DOCS_END / NEXT_PUBLIC_DOCS_YEAR).',
      'Use cases: judging window, investor preview, restricted showcase period. Changes apply on redeploy; the in-page admin panel previews gate states per browser.',
      'Full admin publishing (WYSIWYG, draft/publish, versioning) is designed for the main-admin console once the backend is live; content is data-driven today so that migration is mechanical.',
    ],
  },
];

export interface TeamMember {
  name: string;
  role: string;
  email?: string; // only when already public
  photo?: string; // /brand/... or uploaded path; fallback avatar otherwise
}

export const TEAM_NAME = 'Team Axena';
export const TEAM_MEMBERS: TeamMember[] = [
  { name: 'MD Shahid Hossain Lekhon', role: 'Team Leader · Founder, DigiTiles (AXENA)' },
  { name: 'Team Axena member', role: 'Add name, role, photo and public email in docs-content.ts' },
  { name: 'Team Axena member', role: 'Add name, role, photo and public email in docs-content.ts' },
  { name: 'Team Axena member', role: 'Add name, role, photo and public email in docs-content.ts' },
  { name: 'Team Axena member', role: 'Add name, role, photo and public email in docs-content.ts' },
];

export type FeatureStatus = 'Live' | 'Beta' | 'Built (local)' | 'Roadmap';
export const FEATURE_MATRIX: { feature: string; status: FeatureStatus; note: string }[] = [
  { feature: 'Bilingual ecosystem website (bn/en)', status: 'Live', note: 'Cloudflare Workers, deployed from GitHub main' },
  { feature: 'Marketplace / catalogue / dealers', status: 'Beta', note: 'Demo catalogue data until real partners onboard' },
  { feature: 'Tile calculator (engineering maths)', status: 'Live', note: 'Boxes, openings, skirting, adhesive, grout, spacers, weight' },
  { feature: 'AI calculator advice', status: 'Built (local)', note: 'Backend + FastAPI; needs hosting/key to go live' },
  { feature: '3D visualizer / photo mode', status: 'Beta', note: 'Device-dependent; discoverability improving' },
  { feature: 'Live AR (WebXR)', status: 'Beta', note: 'Android Chrome + ARCore; photo/3D fallback elsewhere' },
  { feature: 'AI assistant (RAG, citations)', status: 'Built (local)', note: 'Retrieval engine tested; LLM needs server-side key' },
  { feature: 'Image / camera / circle-to-search', status: 'Roadmap', note: 'Cosine-match prototype in AI service' },
  { feature: 'Professional directory + direct connection', status: 'Beta', note: 'Role application/approval flow in backend' },
  { feature: 'Transport per-km estimator', status: 'Live', note: 'Distance \u00d7 confirmed standard rate; no invented rate' },
  { feature: 'Interior / workers pages', status: 'Live', note: 'Booking flow is roadmap' },
  { feature: 'Main/sub-admin console', status: 'Built (local)', note: 'Frontend + backend merged; needs live backend + secure admin setup' },
  { feature: 'Dealer ERP / manufacturer supply-chain AI', status: 'Roadmap', note: 'Forecast/reorder tools prototyped in AI service' },
  { feature: 'llms.txt for AI judges/crawlers', status: 'Live', note: 'Site root, PR #54' },
  { feature: 'Live /docs (this page)', status: 'Live', note: 'Admin toggle + scheduling, search, export' },
];

export const API_TABLE: { method: string; path: string; purpose: string; auth: string }[] = [
  { method: 'POST', path: '/api/auth/login · /register', purpose: 'Sign in / create account (one approved role to start)', auth: 'Public, rate-limited' },
  { method: 'GET', path: '/api/catalogue', purpose: 'Published products of approved partners', auth: 'Public, rate-limited' },
  { method: 'POST', path: '/api/calculator/advice', purpose: 'AI calculator advice (bn/en)', auth: 'Login, 10/user/hour' },
  { method: 'POST', path: '/api/role-applications', purpose: 'Apply for an additional role', auth: 'Login' },
  { method: 'GET', path: '/api/admin/overview · /analytics', purpose: 'Ecosystem overview, business analytics', auth: 'Main/sub-admin permission' },
  { method: 'GET/POST', path: '/api/admin/users · /orders · /listings', purpose: 'Admin management queues', auth: 'Granted permission only' },
  { method: 'POST', path: '/api/admin/sub-admins · /permissions', purpose: 'Grant/revoke sub-admin permissions', auth: 'Main admin only' },
  { method: 'GET', path: '/api/admin/audit-log', purpose: 'Audit trail', auth: 'Main admin only (never delegable)' },
  { method: 'POST', path: 'ai-service /v1/calculator/advice', purpose: 'Engineering calculator + advice', auth: 'API key when deployed' },
  { method: 'POST', path: 'ai-service /v1/assistant (RAG)', purpose: 'Catalogue assistant with citations', auth: 'API key when deployed' },
  { method: 'GET', path: 'ai-service /health · /v1/tools', purpose: 'Health + per-role tool registry', auth: 'API key when deployed' },
];

export function docsToMarkdown(): string {
  const lines: string[] = [
    '# DigiTiles — Live Docs',
    '',
    'Connected, AI-powered construction ecosystem for Bangladesh — construction materials and services, especially tiles and professionals.',
    '',
  ];
  for (const group of ['pitch', 'technical'] as DocsGroup[]) {
    lines.push(group === 'pitch' ? '## Pitch Deck' : '## Technical Documentation', '');
    for (const s of DOCS_SECTIONS.filter((x) => x.group === group)) {
      lines.push(`### ${s.title}`, '', s.summary, '');
      for (const b of s.bullets) lines.push(`- ${b}`);
      lines.push('');
    }
  }
  lines.push('## Feature Matrix', '', '| Feature | Status | Note |', '|---|---|---|');
  for (const f of FEATURE_MATRIX) lines.push(`| ${f.feature} | ${f.status} | ${f.note} |`);
  lines.push('', '## API', '', '| Method | Path | Purpose | Auth |', '|---|---|---|---|');
  for (const a of API_TABLE) lines.push(`| ${a.method} | \`${a.path}\` | ${a.purpose} | ${a.auth} |`);
  lines.push('', `## ${TEAM_NAME}`, '');
  for (const m of TEAM_MEMBERS) lines.push(`- **${m.name}** — ${m.role}${m.email ? ` (${m.email})` : ''}`);
  lines.push('');
  return lines.join('\n');
}
