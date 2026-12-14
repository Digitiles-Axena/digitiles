# Admin frontend — main vs sub administration

## Model
- **Main admin (owner):** full ecosystem overview/control, business analysis/analytics,
  approvals, system settings, and the only account that can create sub-admins or edit
  their permission policies.
- **Sub-admin:** sees only sections granted by their policy (e.g. approvals only).
  Navigation, pages and sections are permission-gated in the UI; **the backend must
  re-check every request** — UI hiding is never the security boundary.
- `sub_admins.manage` is main-only and can never be granted to a sub-admin
  (stripped in `src/domain/admin-permissions.ts`, enforced in the mock API).

## Pages
`/admin` overview (ecosystem + business + queues + system) · `/admin/approvals` ·
`/admin/ecosystem` (customers, dealers/manufacturers, transport, professionals,
workers, listings, orders) · `/admin/analytics` · `/admin/reports` ·
`/admin/settings` (config + main-only sub-admins/policies) · `/admin/security`
(own password change: current + new + confirm, nothing stored client-side).
Existing users/verification/moderation/catalog/oversight/content/leads/audit pages
are now permission-gated in navigation.

## Backend contract needed (frontend ready, mock/gated fallback labelled "Demo data")
1. Session (`GET /auth/me`, login) includes
   `admin: { level: "main" | "sub", permissions: string[] }`.
   Until then an approved ADMIN defaults to main (the existing sole admin).
2. Enforce permissions server-side per endpoint; return permission-scoped
   `/admin/stats` for sub-admins.
3. `POST /api/auth/change-password { currentPassword, newPassword }` — verify
   current (bcrypt), hash new, revoke other sessions, audit-log. No password is
   ever hardcoded or stored in the frontend.
4. Sub-admin/policy CRUD endpoints behind main-admin check only.
5. Real analytics/orders aggregates for `/admin/reports` + `/admin/orders`
   (responseRate may be fraction or percent; UI normalises).
