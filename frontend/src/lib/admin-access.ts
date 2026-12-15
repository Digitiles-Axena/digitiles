import { DEMO_ACCOUNTS, JUDGE_DEMO } from './demo';
import { isReal } from '@/services/real/config';

/**
 * Whether this build serves the admin console at all. A production build without the real backend's sign-in has no
 * way to authenticate an admin (the mock API runs in the visitor's browser), so the admin routes answer 404 there. Judge Demo serves the mock admin console (fake data only) for judging.
 */
export const ADMIN_CONSOLE_AVAILABLE = DEMO_ACCOUNTS || JUDGE_DEMO || isReal('auth');

/** Admin messages a signed-out visitor needs: only the sign-in and two-step screens. */
export const ADMIN_AUTH_KEYS = [
  'loginTitle',
  'loginSub',
  'loginNote',
  'mfaTitle',
  'mfaSub',
  'mfaCode',
] as const;
