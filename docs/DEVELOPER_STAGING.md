# Developer staging — sign-up without weakening production

## Rule (security first)
- **Production** (`digitiles.digitiles-axena.workers.dev`): sign-up / password reset stay **locked**. Only the five Judge Demo mock accounts can sign in. Never set `NEXT_PUBLIC_DEMO_ACCOUNTS=true` on a public origin — `frontend/next.config.ts` refuses that build, by design.
- **Developers** sign up only on **local** or a **private staging** deployment. No shared demo password/OTP is ever exposed publicly (anyone could become mock admin).
- **No common/team password.** Each team member signs up with their own allowlisted email and sets their own password at sign-up. Never share, commit, or hard-code a common password.

## Team allowlist (staging only)
Only these team emails may pass the Cloudflare Access gate on the staging deployment and sign up there. This list does **not** grant any access on production, where sign-up stays locked.

- islamtanzim2000@gmail.com
- joyetamondal958@gmail.com
- md.zunayed02@gmail.com
- shahidhossainlekhon99@gmail.com
- shahidlekhon06@gmail.com
- syed.mostafa.ashef@g.bracu.ac.bd

To add/remove a member: update this list in a PR **and** update the Cloudflare Access policy to match, then verify from a logged-out browser that a non-allowlisted email is blocked.

## Option A — Local (works today, zero cost)
```bash
cd frontend
cp .env.example .env.local   # NEXT_PUBLIC_DEMO_ACCOUNTS=true + localhost site URL
npm install
npm run dev                  # http://localhost:3000/bn/register
```
In development `DEMO_ACCOUNTS` is on (`frontend/src/lib/demo.ts`), so register, OTP and reset work against the mock API. Each developer gets their own machine-local accounts; nothing touches production.

## Option B — Shared private staging (team testing)
1. Deploy a **separate** Cloudflare Worker, e.g. `digitiles-staging`, from a `staging` branch — never reuse the production Worker.
2. Protect it with **Cloudflare Access** (Zero Trust): allowlist only the team emails above. This is the security gate that makes staging sign-up safe.
3. Staging build variables (build-time, inlined):
   - `NEXT_PUBLIC_SITE_URL=https://<staging-origin>`
   - Do **not** set `NEXT_PUBLIC_DEMO_ACCOUNTS=true` (public-origin build refuses it).
   - For real accounts: deploy the Express backend separately (staging instance + staging DB), set `NEXT_PUBLIC_REAL_API_URL=<staging backend origin, no /api>`, `NEXT_PUBLIC_REAL_AREAS=auth,...`, and backend `FRONTEND_URL=<staging origin>`.
4. Until the staging backend exists, staging behaves like production (Judge Demo only) — developers use Option A for sign-up testing.
5. Each allowlisted member signs up on staging with their own email and sets their own password; there is no common password to share.

## Option C — Production real sign-up (after judging)
Deploy backend (production instance), set Cloudflare **build** vars `NEXT_PUBLIC_REAL_API_URL` + `NEXT_PUBLIC_REAL_AREAS` incl. `auth`, backend `FRONTEND_URL=https://digitiles.digitiles-axena.workers.dev`, redeploy. Then set `NEXT_PUBLIC_JUDGE_DEMO=false` and redeploy to retire Judge Demo.

## Checklist before any staging goes live
- [ ] Cloudflare Access allowlist = the six team emails above only, verified from a logged-out browser
- [ ] Separate Worker + separate backend/DB from production
- [ ] No secrets in repo; staging secrets only in Cloudflare/backend secret stores; no common password
- [ ] `NEXT_PUBLIC_DEMO_ACCOUNTS` unset on every public origin
- [ ] Production sign-up still locked (Judge Demo only)
