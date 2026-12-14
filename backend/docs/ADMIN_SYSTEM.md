# DigiTiles admin system (backend)

Status: implemented in this PR; needs the migration + seed run on the real
database and a frontend dashboard wired to these endpoints before it is live.

## Who is who

- **MAIN_ADMIN** — the single platform owner (Lekhon). Full ecosystem
  overview/control, business analytics, audit log, and the only account that
  can create sub-admins or grant/revoke their permissions.
- **SUB_ADMIN** — no access by default. Gets exactly the permissions the main
  admin grants, enforced on the backend for every admin route (roles and
  permissions are reloaded from the database on every request, so revocation
  is immediate).
- **ADMIN** (legacy) — treated as main admin in code so the existing admin
  account keeps working during migration. It must be removed from everyone
  except the owner (see rollout).

Grantable permissions: `overview.view`, `analytics.view`, `users.view`,
`orders.view`, `listings.view`, `role_applications.review`, `catalog.manage`,
`visualizer.review`, `visualizer.stats`.
Main-only, never grantable: `sub_admins.manage`, `audit.view`.

## Endpoints (all under /api, Bearer JWT)

| Route | Permission |
|---|---|
| GET /admin/permissions | any admin (own effective permissions) |
| GET /admin/overview | overview.view |
| GET /admin/analytics?days=30 | analytics.view |
| GET /admin/users, /admin/orders, /admin/listings | users.view / orders.view / listings.view |
| GET/POST /admin/sub-admins, PATCH /admin/sub-admins/:id/permissions, DELETE /admin/sub-admins/:id | main admin only |
| GET /admin/audit-log | main admin only |
| GET/PATCH /admin/role-applications | role_applications.review |
| /admin/categories, /admin/products | catalog.manage |
| /admin/visualizer-assets, /admin/visualizer/stats | visualizer.review / visualizer.stats |
| POST /auth/change-password | signed-in user, current password required |
| POST /auth/forgot-password, /auth/reset-password | public, rate-limited, generic responses |

Overview/analytics report real counts only (users by role, orders by status,
listings, approvals, daily series, top partners/products, visualizer events).
**Commission is `null` with an explanatory note**: no commission field exists
in the schema yet, and gross merchandise value is partner sales value, not
DigiTiles income. Do not display it as profit.

## Password rotation (secure flow)

- Never send a password in chat/email/tickets. The owner sets it either in
  the signed-in change-password screen (current + new password over TLS) or
  via the server environment when running `npm run create-admin` once.
- Change: current password verified (bcrypt), new password 14+ chars for
  admins (12+ others), demo/placeholder passwords rejected, `tokenVersion`
  bumped so every other session/token dies immediately.
- Reset: `forgot-password` always returns the same generic message, stores
  only the SHA-256 hash of a random single-use 30-minute token, and POSTs
  `{email, resetToken}` server-to-server to `RESET_MAILER_URL` (with optional
  `RESET_MAILER_KEY`) for email delivery. **Until a mailer is configured, no
  reset email is sent** — wire an email provider before advertising it.
- Demo guard: in production (`NODE_ENV=production`) known demo/placeholder
  passwords can never sign in, and the server refuses to start with
  `DEMO_MODE`/`ENABLE_DEMO_LOGIN` enabled.

## Rollout checklist (team)

1. Merge PR #47 (security hardening) and this PR (rebase: both touch
   `backend/src/app.js` auth no-store and `backend/src/middleware/auth.js`;
   this PR already includes those two fixes).
2. `npx prisma migrate deploy && npx prisma db seed` on the real database.
3. Set `ADMIN_EMAIL` (owner's email) + a fresh strong `ADMIN_PASSWORD` in the
   server secret manager only, run `npm run create-admin` once, then remove
   `ADMIN_PASSWORD`. The script refuses to create a second main admin.
4. Verify exactly one MAIN_ADMIN exists and remove/suspend the legacy ADMIN
   role from every other account (they become sub-admins only if the owner
   grants them permissions via the API).
5. Configure `RESET_MAILER_URL`/`RESET_MAILER_KEY`, `NODE_ENV=production`.
6. Frontend: gate admin UI on `GET /admin/permissions`, build the main-admin
   overview/analytics dashboard on `/admin/overview` + `/admin/analytics`.

## Audit

Admin mutations, sub-admin grants/revokes, and admin password changes/resets
are written to `admin_audit_logs` (actor, action, target, time, IP). No
passwords or tokens are ever logged.
