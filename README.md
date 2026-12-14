# DigiTiles

Official development workspace for the DigiTiles website and digital platform.

## Repository structure

```
digitiles/
├── frontend/        # Website / web app (UI). Talks to the backend API only.
├── backend/         # API server, database schema, business logic. See backend/README.md
└── documentation/   # Project documentation
```

- **Frontend and backend are fully separated.** The frontend never connects
  to the database directly; every data access goes through the backend API.
- **Backend rules live in the backend.** Roles, permissions and approvals are
  enforced server-side — the frontend only shows/hides UI based on what the
  API says the signed-in user may do.
- Each side has its own `package.json`, `.env.example` and README. Start with
  the README inside the folder you are working on.

## Admin system

Main admin (platform owner) vs sub-admins with granted permissions, business
overview/analytics API, and secure password rotation are documented in
[`backend/docs/ADMIN_SYSTEM.md`](backend/docs/ADMIN_SYSTEM.md).
