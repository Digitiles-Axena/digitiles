# DigiTiles

Official development workspace for the DigiTiles website and digital platform —
an AI-powered connected construction ecosystem for Bangladesh (customers, dealers /
suppliers / manufacturers, engineers / architects / designers, transport providers,
and skilled workers under one platform).

## Repository structure

```
frontend/       Next.js app (public site + customer / partner / professional / admin
                workspaces). Start with frontend/README.md.
backend/        Express + PostgreSQL API (auth, catalogue, role applications, …).
documentation/  Product / API documentation shared by frontend and backend.
.github/        CI workflows.
```

Frontend and backend are deliberately separate: the frontend talks to the backend
only through the typed API contract (`frontend/src/contracts/`, parsed with Zod),
and ships with a mock API (`frontend/src/mocks/`) so every screen works before an
endpoint exists. Mock/demo data is always labelled in the UI.

## Admin console

Main administration (owner) has the full ecosystem + business overview; sub-admins
see only the sections the main admin grants them. Map of the code and the backend
contract still needed: [`frontend/docs/admin-frontend.md`](frontend/docs/admin-frontend.md).

## Working rules

- Work on a separate branch and open a pull request for team review — no direct
  pushes to `main`, no merging your own PR without explicit approval.
- No deletions of code/files/data without explicit approval.
- No secrets or real passwords in code, docs, or chat; credentials live in the
  platform secret store / environment only.
