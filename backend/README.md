# DigiTiles Backend

API server, database integration and business logic (Node.js + Express +
Prisma/PostgreSQL). The frontend lives in `../frontend/` and only talks to
this API — it never touches the database.

## Structure

```
backend/
├── prisma/
│   ├── schema.prisma        # Database schema (single source of truth)
│   ├── migrations/          # One folder per migration, applied in order
│   └── seed.js              # Roles + categories (idempotent upserts)
├── src/
│   ├── server.js            # Entry point; refuses weak JWT secret / demo mode in production
│   ├── app.js               # Express app: security headers, CORS, route mounting
│   ├── config/              # Prisma client
│   ├── middleware/          # authenticate (JWT + DB role/permission reload), rate limits
│   ├── routes/              # One router per area; permission gate declared here
│   ├── controllers/         # Request handlers (auth, admin, catalog, orders, ...)
│   ├── services/            # Shared logic: permissions, password policy, audit, visualizer, ...
│   └── scripts/             # One-off ops scripts (e.g. createAdmin = create the single main admin)
├── test/                    # node --test suite (in-memory Prisma stand-in, see test/helpers.js)
├── docs/                    # Backend design/ops docs (ADMIN_SYSTEM.md, ...)
├── .env.example             # Every env var documented; real values go in .env / secret manager only
└── package.json
```

## Conventions for developers

- **New endpoint?** Add the handler in `src/controllers/`, mount it in a
  router in `src/routes/`, and declare its permission gate in the router
  (`requirePermission(...)` / `requireMainAdmin`). Never rely on the
  frontend hiding a button.
- **Roles & permissions:** `MAIN_ADMIN` (single owner, all permissions),
  `SUB_ADMIN` (only permissions the main admin grants), plus `CUSTOMER`,
  `PARTNER`, `PROFESSIONAL`, `LOGISTICS`. Full model:
  [`docs/ADMIN_SYSTEM.md`](docs/ADMIN_SYSTEM.md).
- **Schema change?** Edit `prisma/schema.prisma` AND add a migration folder
  under `prisma/migrations/` in the same PR.
- **Secrets:** never commit real keys/passwords. `.env.example` holds
  placeholders + explanations only.
- **Tests:** add/extend tests in `test/` for auth/permission changes.

## Run

```bash
npm ci
cp .env.example .env        # fill in real values locally
npx prisma migrate deploy
npx prisma db seed
npm run create-admin        # one-time: creates the single MAIN_ADMIN from ADMIN_EMAIL/ADMIN_PASSWORD
npm test
npm start
```
