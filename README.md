# DigiTiles

Official development workspace for the DigiTiles website and digital platform —
an AI-powered connected construction ecosystem for Bangladesh (customers, dealers /
suppliers / manufacturers, engineers / architects / designers, transport providers,
and skilled workers under one platform).

## Repository structure

```
digitiles/
├── frontend/        # Website / web app (UI). Talks to the backend API only.
│                    # Public site + customer / partner / professional / admin
│                    # workspaces. Start with frontend/README.md.
├── backend/         # API server, database schema, business logic. See backend/README.md
├── ai-service/      # FastAPI/Python AI tools (RAG assistant, AI calculator, 3D/AR config)
└── documentation/   # Project documentation
```

Frontend and backend are deliberately separate: the frontend talks to the backend
only through the typed API contract (`frontend/src/contracts/`, parsed with Zod),
and ships with a mock API (`frontend/src/mocks/`) so every screen works before an
endpoint exists. Mock/demo data is always labelled in the UI. Roles, permissions
and approvals are enforced server-side — the frontend only shows/hides UI based
on what the API says the signed-in user may do. Each side has its own
`package.json`, `.env.example` and README.

## Admin console

Main administration (owner) has the full ecosystem + business overview; sub-admins
see only the sections the main admin grants them. Frontend map of the code and the
backend contract: [`frontend/docs/admin-frontend.md`](frontend/docs/admin-frontend.md).
Backend main/sub-admin permissions, overview/analytics API, and secure password
rotation: [`backend/docs/ADMIN_SYSTEM.md`](backend/docs/ADMIN_SYSTEM.md).

## Working rules

- Work on a separate branch and open a pull request for team review — no direct
  pushes to `main`, no merging your own PR without explicit approval.
- No deletions of code/files/data without explicit approval.
- No secrets or real passwords in code, docs, or chat; credentials live in the
  platform secret store / environment only.
