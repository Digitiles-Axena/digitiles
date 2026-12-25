/**
 * Demo sign-in: the mock accounts (customer@digitiles.test …), their shared password and the fixed OTP/MFA code.
 *
 * On in development and tests only. A production build has it OFF unless NEXT_PUBLIC_DEMO_ACCOUNTS=true, which
 * next.config.ts accepts only for a localhost build (the e2e suite). With it off:
 *  - the mock API refuses every sign-in, registration, code and password-reset call, and ignores mock session
 *    cookies, so no browser can become a mock admin, partner or customer;
 *  - the demo password and codes are not in the shipped JavaScript (both values below are folded to null at build
 *    time and the strings are dropped);
 *  - no page shows demo hints.
 * Real accounts always go through the backend (NEXT_PUBLIC_REAL_API_URL), which this switch never affects.
 *
 * Judge Demo (separate, narrow): for CloudCamp judging, the five judge accounts below may sign in on the public
 * demo site with the shared mock password. This is mock data only — no real backend, no real customer/dealer data,
 * and the real main-admin account is untouched. Registration, password reset and the dev "sign in as" panel stay
 * locked in production. Turn it off after judging with NEXT_PUBLIC_JUDGE_DEMO=false and a redeploy.
 */
export const DEMO_ACCOUNTS =
  process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO_ACCOUNTS === 'true';

/** Judge Demo is on unless explicitly disabled; see the note above. */
export const JUDGE_DEMO = process.env.NEXT_PUBLIC_JUDGE_DEMO !== 'false';

/** The only accounts that may sign in through Judge Demo on a public build. */
export const JUDGE_EMAILS = [
  'customer@digitiles.equisaas-bd.com',
  'dealer@digitiles.equisaas-bd.com',
  'manager@digitiles.equisaas-bd.com',
  'admin@digitiles.equisaas-bd.com',
  'sylhet.dealer@digitiles.equisaas-bd.com',
] as const;

export const isJudgeEmail = (email: string) =>
  (JUDGE_EMAILS as readonly string[]).includes(email.trim().toLowerCase());

/**
 * Team allowlist sign-up: only these six team emails may register on the public site.
 * Each member sets their own password at sign-up; there is no common/team password.
 * The mock account lives only in that browser (mock data, customer role only) until the
 * real backend is connected, where the same allowlist is enforced server-side
 * (backend/src/services/teamAllowlist.js). Everyone else stays blocked.
 */
export const TEAM_EMAILS = [
  'islamtanzim2000@gmail.com',
  'joyetamondal958@gmail.com',
  'md.zunayed02@gmail.com',
  'shahidhossainlekhon99@gmail.com',
  'shahidlekhon06@gmail.com',
  'syed.mostafa.ashef@g.bracu.ac.bd',
] as const;

export const isTeamEmail = (email: string) =>
  (TEAM_EMAILS as readonly string[]).includes(email.trim().toLowerCase());

/** The mock accounts' password, or null when demo sign-in is off. */
export const DEMO_PASSWORD: string | null = DEMO_ACCOUNTS ? 'demo1234' : null;

/** Shared mock-only password for the five judge accounts, or null when Judge Demo is off. */
export const JUDGE_PASSWORD: string | null = JUDGE_DEMO || DEMO_ACCOUNTS ? 'demo1234' : null;

/** The fixed OTP / MFA / reset code of the mock API, or null when demo sign-in is off. */
export const DEMO_CODE: string | null = DEMO_ACCOUNTS ? '123456' : null;

/** Fixed MFA code for the judge admin demo account, or null when Judge Demo is off. */
export const JUDGE_CODE: string | null = JUDGE_DEMO || DEMO_ACCOUNTS ? '123456' : null;

/** Hints shown on the sign-in forms (development demo, or the labelled Judge Demo). */
export const DEMO_HINTS =
  DEMO_ACCOUNTS || JUDGE_DEMO
    ? {
        login: DEMO_ACCOUNTS
          ? {
              bn: 'ডেমো: customer@ / partner@ / pro@ / multi@digitiles.test, পাসওয়ার্ড demo1234',
              en: 'Demo: customer@ / partner@ / pro@ / multi@digitiles.test, password demo1234',
            }
          : {
              bn: 'Judge Demo (mock data): customer@ / dealer@ / manager@ / sylhet.dealer@digitiles.equisaas-bd.com, পাসওয়ার্ড demo1234',
              en: 'Judge Demo (mock data): customer@ / dealer@ / manager@ / sylhet.dealer@digitiles.equisaas-bd.com, password demo1234',
            },
        adminLogin: DEMO_ACCOUNTS
          ? {
              bn: 'ডেমো: admin@digitiles.test / demo1234',
              en: 'Demo: admin@digitiles.test / demo1234',
            }
          : {
              bn: 'Judge Demo (mock data): admin@digitiles.equisaas-bd.com / demo1234',
              en: 'Judge Demo (mock data): admin@digitiles.equisaas-bd.com / demo1234',
            },
        code: { bn: 'ডেমো কোড: 123456', en: 'Demo code: 123456' },
      }
    : null;
