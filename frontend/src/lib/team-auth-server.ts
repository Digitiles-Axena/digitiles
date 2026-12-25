import { isTeamEmail } from './demo';
import { teamUserId } from './team-auth-shared';

/**
 * Shared team sign-in store (server only).
 *
 * Why this exists: the mock API has two different databases — the browser's
 * localStorage copy (MSW) and the Worker's in-memory copy — so a team member
 * could register in one and fail to sign in from the other ("account already
 * exists" on register, "password incorrect" on login). Team auth therefore
 * runs only on the server, backed by the TEAM_AUTH KV namespace when bound
 * (same record on every device/browser), with an in-memory fallback for
 * local dev/tests. Only the six allowlisted team emails may use it, customer
 * role only, mock data only — the real backend replaces this later.
 *
 * Recovery: forgot/reset uses the same demo code the site already shows on
 * the verification screen. Reset creates-or-overwrites the team record, so an
 * account created by an earlier test can be recovered by its owner setting
 * their own password. Nobody shares a password with anyone.
 */
export interface TeamRecord {
  name: string;
  email: string;
  district: string;
  salt: string;
  hash: string;
  status: 'unverified' | 'active';
  createdAt: string;
}

export interface TeamStore {
  get(email: string): Promise<TeamRecord | null>;
  put(record: TeamRecord): Promise<void>;
}

export const memoryTeamStore = (backing = new Map<string, TeamRecord>()): TeamStore => ({
  get: async (email) => backing.get(email) ?? null,
  put: async (record) => void backing.set(record.email, record),
});

/** Demo verification/reset code, shown on the site's own verification screen. */
export const TEAM_DEMO_CODE = '123456';

export class TeamAuthError extends Error {
  constructor(
    public status: number,
    public code: string,
    public bn: string,
    public en: string,
  ) {
    super(en);
  }
}

const err = {
  denied: () =>
    new TeamAuthError(403, 'PERMISSION_DENIED', 'এই সাইটে এখন সাইন ইন করা যাচ্ছে না।', 'Sign-in is not available on this site right now.'),
  badLogin: () =>
    new TeamAuthError(401, 'UNAUTHENTICATED', 'ইমেইল/মোবাইল বা পাসওয়ার্ড সঠিক নয়।', 'Email/mobile or password is incorrect.'),
  conflict: () =>
    new TeamAuthError(
      409,
      'CONFLICT',
      'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে। পাসওয়ার্ড ভুলে গেছেন থেকে নতুন পাসওয়ার্ড সেট করুন।',
      'An account already exists with this email. Use “Forgot password” to set a new password.',
    ),
  badCode: () => new TeamAuthError(422, 'VALIDATION', 'কোডটি সঠিক নয়।', 'The code is incorrect.'),
  shortPassword: () =>
    new TeamAuthError(422, 'VALIDATION', 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', 'Password must be at least 8 characters.'),
};

const normalise = (v: unknown) => String(v ?? '').trim().toLowerCase();
const str = (v: unknown) => String(v ?? '');

async function hashPassword(salt: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function makeRecord(
  name: string,
  email: string,
  district: string,
  password: string,
  status: TeamRecord['status'],
  createdAt = new Date().toISOString(),
): Promise<TeamRecord> {
  const salt = crypto.randomUUID();
  return { name, email, district, salt, hash: await hashPassword(salt, password), status, createdAt };
}

export function teamSession(record: TeamRecord) {
  const expiresAt = Date.now() + 8 * 3_600_000;
  return {
    expiresAt,
    cookie: `${teamUserId(record.email)}|${expiresAt}|0|customer|${encodeURIComponent(record.name)}`,
    body: {
      session: {
        user: { id: teamUserId(record.email), name: record.name, email: record.email },
        roles: [{ role: 'customer', status: 'approved' }],
        workspaces: ['customer'],
        defaultWorkspace: 'customer',
        expiresAt: new Date(expiresAt).toISOString(),
        mfaPending: false,
      },
      redirectTo: '/account',
    },
  };
}

export interface TeamAuthResult {
  status: number;
  body: Record<string, unknown>;
  cookie?: string;
}

/** Pure action handler; the route wires it to KV (or memory) storage. */
export async function teamAuthAction(
  store: TeamStore,
  action: string,
  body: Record<string, unknown>,
): Promise<TeamAuthResult> {
  if (action === 'register') {
    const email = normalise(body.identifier);
    if (!isTeamEmail(email) || str(body.role || 'customer') !== 'customer') throw err.denied();
    if (str(body.password).length < 8) throw err.shortPassword();
    if (await store.get(email)) throw err.conflict();
    const record = await makeRecord(str(body.name) || email.split('@')[0], email, str(body.district), str(body.password), 'unverified');
    await store.put(record);
    return {
      status: 200,
      body: {
        userId: teamUserId(email),
        verificationChannel: 'email',
        maskedTarget: email.replace(/(.).+(@.+)/, '$1•••$2'),
      },
    };
  }

  if (action === 'verify-otp') {
    const email = normalise(str(body.userId).replace(/^u-team-/, ''));
    if (!isTeamEmail(email)) throw err.denied();
    if (str(body.code) !== TEAM_DEMO_CODE) throw err.badCode();
    const record = await store.get(email);
    if (!record) throw err.badLogin();
    record.status = 'active';
    await store.put(record);
    const s = teamSession(record);
    return { status: 200, body: s.body, cookie: s.cookie };
  }

  if (action === 'login') {
    const email = normalise(body.identifier);
    if (!isTeamEmail(email)) throw err.denied();
    const record = await store.get(email);
    if (!record || record.hash !== (await hashPassword(record.salt, str(body.password)))) throw err.badLogin();
    const s = teamSession(record);
    return { status: 200, body: s.body, cookie: s.cookie };
  }

  if (action === 'forgot') {
    const email = normalise(body.identifier);
    if (!isTeamEmail(email)) throw err.denied();
    return {
      status: 200,
      body: { ok: true, maskedTarget: email.replace(/(.).+(@.+)/, '$1•••$2'), demoCode: TEAM_DEMO_CODE },
    };
  }

  if (action === 'reset') {
    const email = normalise(body.identifier);
    if (!isTeamEmail(email)) throw err.denied();
    if (str(body.code) !== TEAM_DEMO_CODE) throw err.badCode();
    if (str(body.password).length < 8) throw err.shortPassword();
    const existing = await store.get(email);
    // Create-or-overwrite: recovers test-created accounts; owner sets own password.
    const record = await makeRecord(
      existing?.name || str(body.name) || email.split('@')[0],
      email,
      existing?.district || str(body.district),
      str(body.password),
      'active',
      existing?.createdAt,
    );
    await store.put(record);
    return { status: 200, body: { ok: true } };
  }

  throw new TeamAuthError(404, 'NOT_FOUND', 'এন্ডপয়েন্ট নেই।', 'No such endpoint.');
}
