# DigiTiles Visualizer: design documents

Specification set for the **AR Tile Preview** and the **AI-assisted Interior Visualizer**. Nothing here is built yet.
These documents are for review and approval before development starts (Milestone 0).

| # | Document | Covers |
|---|---|---|
| 1 | [01-audit.md](./01-audit.md) | Project audit: what exists today, what can be reused, gaps, environment issues |
| 2 | [02-prd.md](./02-prd.md) | Product requirements, MVP vs future scope, user journeys (diagrams) |
| 3 | [03-ar-spec.md](./03-ar-spec.md) | AR feature specification: photo restyle and Android live AR |
| 4 | [04-visualizer-ai-spec.md](./04-visualizer-ai-spec.md) | 3D room specification, AI features, AI model and service requirements |
| 5 | [05-architecture.md](./05-architecture.md) | System architecture, technology selection, security, performance |
| 6 | [06-data-api-assets.md](./06-data-api-assets.md) | Database changes, API specification, product asset requirements |
| 7 | [07-delivery.md](./07-delivery.md) | UI/UX implementation plan, roadmap, testing, deployment, cost, risks |

## Decisions at a glance

- **One shared engine** with three modes: **Photo restyle** (all devices), **Live AR** (ARCore Android in Chrome, floor
  only) and a **3D room** generated from dimensions. All three use the same real product textures at true scale.
- **Real products only.** The visualizer renders approved catalogue textures. AI recommends products, but only from
  the real catalogue. The server rejects anything else. Generative concept images are out of v1.
- **$0 AI budget.** Surface detection runs on the phone. Gemini's free tier gets text and catalogue data only, never
  room photos. Every AI feature has a non-AI fallback.
- **Backend:** extend the existing Express + Prisma API. **Storage:** Cloudflare R2.
- **Mock parity:** every new endpoint has an MSW mock, so demos and e2e tests work without the backend.

## Open items that block development (owner: DigiTiles)

1. `e:\digitiles` has no `.git` folder. Git currently resolves to an empty repository at the drive root, so changes
   cannot be reviewed as a diff. Re-clone or re-initialise the repository before Milestone 1.
2. Written confirmation that Probity catalogue imagery may be used as visualizer textures.
3. Cloudflare R2 buckets and an API token (see [07-delivery.md](./07-delivery.md#deployment-plan)).
4. Where the backend is hosted, and its CPU/RAM. This affects the server-side detection fallback.
5. Licence check of the chosen segmentation model before public launch.

Status: **Draft for review**, 2026-12-12.
