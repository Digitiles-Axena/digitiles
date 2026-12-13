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
 */
export const DEMO_ACCOUNTS =
  process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO_ACCOUNTS === 'true';

/** The mock accounts' password, or null when demo sign-in is off. */
export const DEMO_PASSWORD: string | null = DEMO_ACCOUNTS ? 'demo1234' : null;

/** The fixed OTP / MFA / reset code of the mock API, or null when demo sign-in is off. */
export const DEMO_CODE: string | null = DEMO_ACCOUNTS ? '123456' : null;

/** Hints shown on the sign-in forms in development only. */
export const DEMO_HINTS = DEMO_ACCOUNTS
  ? {
      login: {
        bn: 'ডেমো: customer@ / partner@ / pro@ / multi@digitiles.test, পাসওয়ার্ড demo1234',
        en: 'Demo: customer@ / partner@ / pro@ / multi@digitiles.test, password demo1234',
      },
      adminLogin: {
        bn: 'ডেমো: admin@digitiles.test / demo1234',
        en: 'Demo: admin@digitiles.test / demo1234',
      },
      code: { bn: 'ডেমো কোড: 123456', en: 'Demo code: 123456' },
    }
  : null;
