import { resolveLanding } from '@/domain/access';
import { commit, getDb, nextId, notify, writeAudit } from '../db';
import { buildSession, encodeSession, parseSession, readCookie, writeCookie } from '../session';
import { DEMO_ACCOUNTS, DEMO_CODE, JUDGE_CODE, JUDGE_DEMO, isJudgeEmail, isTeamEmail } from '@/lib/demo';
import { HttpResponse } from 'msw';
import { SESSION_COOKIE } from '../session';
import { E, HttpError, currentUser, route, str } from '../http';

/**
 * The mock API cannot keep accounts safe (it runs in the visitor's browser), so in a production build it signs no one
 * in: sign-in needs the real backend. See lib/demo.ts.
 */
function demoOnly() {
  if (!DEMO_ACCOUNTS)
    throw new HttpError(
      403,
      'PERMISSION_DENIED',
      'এই সাইটে এখন সাইন ইন করা যাচ্ছে না।',
      'Sign-in is not available on this site right now.',
    );
}
const codeOk = (code: unknown) =>
  (DEMO_CODE !== null && str(code) === DEMO_CODE) || (JUDGE_CODE !== null && str(code) === JUDGE_CODE);

const normalise = (id: string) =>
  id
    .trim()
    .toLowerCase()
    .replace(/[\s-]/g, '')
    .replace(/^\+?880/, '0');

/** JSON response that also sets the mock session cookie (server dispatch; MSW in-browser uses writeCookie). */
const sessionResponse = (body: object, cookie: string | null) =>
  HttpResponse.json(body, {
    headers: {
      'set-cookie': cookie
        ? `${SESSION_COOKIE}=${encodeURIComponent(cookie)}; Path=/; SameSite=Lax; Max-Age=${8 * 3600}`
        : `${SESSION_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`,
    },
  });

export const authHandlers = [
  route('get', '/auth/session', ({ request }) => {
    const s = parseSession(readCookie(request));
    if (!s) return { session: null };
    if (s.expiresAt < Date.now()) throw E.expired();
    const session = buildSession(s.userId, s.expiresAt, s.mfaPending, s.name);
    return { session };
  }),

  route('post', '/auth/login', ({ body }) => {
    // Production: only the five Judge Demo accounts may sign in (mock data only).
    if (!DEMO_ACCOUNTS && !(JUDGE_DEMO && isJudgeEmail(str(body.identifier))) && !isTeamEmail(str(body.identifier))) demoOnly();
    const db = getDb();
    const id = normalise(str(body.identifier));
    const user = db.users.find((u) => normalise(u.email ?? '') === id || normalise(u.phone ?? '') === id);
    if (!user || user.password !== str(body.password)) {
      throw new HttpError(
        401,
        'UNAUTHENTICATED',
        'ইমেইল/মোবাইল বা পাসওয়ার্ড সঠিক নয়।',
        'Email/mobile or password is incorrect.',
      );
    }
    const isAdmin = user.roles.some((r) => r.role === 'admin' && r.status === 'approved');
    if (body.admin && !isAdmin) throw E.denied();
    if (!body.admin && isAdmin)
      throw new HttpError(
        403,
        'PERMISSION_DENIED',
        'অ্যাডমিন অ্যাকাউন্ট আলাদা লগইন ব্যবহার করে।',
        'Admin accounts use the separate admin login.',
      );
    if (user.status === 'suspended')
      throw new HttpError(
        403,
        'PERMISSION_DENIED',
        'এই অ্যাকাউন্ট সাসপেন্ড করা হয়েছে।',
        'This account is suspended.',
      );
    const mfa = !!body.admin && db.systemConfig.mfaRequiredForAdmins;
    const cookie = encodeSession(user.id, mfa);
    writeCookie(cookie);
    const p = parseSession(cookie) ?? { expiresAt: Date.now() + 8 * 3_600_000 };
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: body.admin ? 'admin.login' : 'auth.login',
      objectType: 'user',
      objectId: user.id,
      detail: mfa ? 'MFA step pending' : 'Signed in',
    });
    commit();
    return sessionResponse(
      {
        session: buildSession(user.id, p.expiresAt, mfa),
        redirectTo: mfa ? '/admin/mfa' : resolveLanding(user.roles, user.defaultWorkspace, user.status),
      },
      cookie,
    );
  }),

  route('post', '/auth/mfa', ({ request, body }) => {
    if (!DEMO_ACCOUNTS && !JUDGE_DEMO) demoOnly();
    const user = currentUser(request, { allowMfaPending: true });
    if (!codeOk(body.code)) throw E.validation('কোডটি সঠিক নয়।', 'The code is incorrect.');
    const cookie = encodeSession(user.id, false);
    writeCookie(cookie);
    return sessionResponse({ ok: true, redirectTo: '/admin' }, cookie);
  }),

  route('post', '/auth/logout', ({ request }) => {
    const s = parseSession(readCookie(request));
    writeCookie(null);
    if (s)
      writeAudit({
        actorId: s.userId,
        actorName: s.userId,
        action: 'auth.logout',
        objectType: 'user',
        objectId: s.userId,
        detail: 'Signed out',
      });
    return sessionResponse({ ok: true }, null);
  }),

  /** Dev-only: the "Sign in as" panel. Absent in production builds (handlers only load when mocks are on). */
  route('post', '/auth/demo-login', ({ body }) => {
    demoOnly();
    const user = getDb().users.find((u) => u.id === str(body.userId));
    if (!user) throw E.notFound();
    const admin = user.roles.some((r) => r.role === 'admin');
    const cookie = encodeSession(user.id, false);
    writeCookie(cookie);
    const p = parseSession(cookie) ?? { expiresAt: Date.now() + 8 * 3_600_000 };
    return {
      session: buildSession(user.id, p.expiresAt, false),
      redirectTo: admin ? '/admin' : resolveLanding(user.roles, user.defaultWorkspace, user.status),
    };
  }),

  /** Dev-only: force the current session to expire to show DT-211. */
  route('post', '/auth/expire', ({ request }) => {
    const s = parseSession(readCookie(request));
    if (s) writeCookie(encodeSession(s.userId, false, null, Date.now() - 1000));
    return { ok: true };
  }),

  route('post', '/auth/register', ({ body }) => {
    // Production: only the six allowlisted team emails may register (own password, customer role).
    if (!DEMO_ACCOUNTS && !isTeamEmail(str(body.identifier))) demoOnly();
    if (!DEMO_ACCOUNTS && str(body.role) !== 'customer') throw E.denied();
    const db = getDb();
    const identifier = normalise(str(body.identifier));
    if (
      db.users.some((u) => normalise(u.email ?? '') === identifier || normalise(u.phone ?? '') === identifier)
    ) {
      throw E.conflict(
        'এই ইমেইল/মোবাইল দিয়ে আগেই অ্যাকাউন্ট আছে।',
        'An account already exists with this email/mobile.',
      );
    }
    const role = str(body.role) as 'customer' | 'partner' | 'professional';
    const userId = nextId('u');
    const isEmail = identifier.includes('@');
    db.users.push({
      id: userId,
      name: str(body.name),
      email: isEmail ? identifier : undefined,
      phone: isEmail ? undefined : identifier,
      district: str(body.district),
      status: 'unverified',
      roles: [
        {
          role,
          status: role === 'customer' ? 'approved' : 'pending',
          subtype: str(body.subtype) || undefined,
        },
      ],
      defaultWorkspace: role === 'customer' ? 'customer' : null,
      createdAt: new Date().toISOString(),
      password: str(body.password),
    });
    (db.pendingOtp ??= {})[userId] = DEMO_CODE ?? JUDGE_CODE ?? crypto.randomUUID();
    if (role !== 'customer') {
      db.roleApplications.unshift({
        id: nextId('ra'),
        userId,
        applicantName: str(body.name),
        role,
        subtype: str(body.subtype),
        kind: 'initial',
        status: 'pending',
        profile: Object.fromEntries(
          Object.entries((body.business as Record<string, unknown>) ?? {}).map(([k, v]) => [k, String(v)]),
        ),
        documents: [],
        submittedAt: new Date().toISOString(),
        decisions: [],
      });
    }
    writeAudit({
      actorId: userId,
      actorName: str(body.name),
      action: 'user.register',
      objectType: 'user',
      objectId: userId,
      detail: `Registered as ${role}`,
    });
    commit();
    const masked = isEmail
      ? identifier.replace(/(.).+(@.+)/, '$1•••$2')
      : identifier.replace(/\d(?=\d{3})/g, '•');
    return { userId, verificationChannel: isEmail ? 'email' : 'sms', maskedTarget: masked };
  }),

  route('post', '/auth/verify-otp', ({ body }) => {
    if (!DEMO_ACCOUNTS) {
      const u = getDb().users.find((x) => x.id === str(body.userId));
      if (!u?.email || !isTeamEmail(u.email)) demoOnly();
    }
    const db = getDb();
    const userId = str(body.userId);
    if (!codeOk(body.code) || (db.pendingOtp?.[userId] !== undefined && db.pendingOtp[userId] !== str(body.code)))
      throw E.validation('কোডটি সঠিক নয়।', 'The code is incorrect.');
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw E.notFound();
    user.status = 'active';
    if (db.pendingOtp) delete db.pendingOtp[userId];
    const cookie = encodeSession(user.id);
    writeCookie(cookie);
    if (user.roles.some((r) => r.status === 'pending')) {
      notify(
        user.id,
        'verification',
        { bn: 'আবেদন জমা হয়েছে', en: 'Application submitted' },
        { bn: 'অ্যাডমিন রিভিউর পর জানানো হবে।', en: 'We will notify you after admin review.' },
      );
    }
    commit();
    const p = parseSession(cookie) ?? { expiresAt: Date.now() + 8 * 3_600_000 };
    return sessionResponse(
      {
        session: buildSession(user.id, p.expiresAt, false),
        redirectTo: resolveLanding(user.roles, user.defaultWorkspace, user.status),
      },
      cookie,
    );
  }),

  route('post', '/auth/forgot', ({ body }) => {
    // Team recovery (shared store is primary; this keeps the mock consistent too).
    if (!DEMO_ACCOUNTS && !isTeamEmail(str(body.identifier))) demoOnly();
    return { ok: true, maskedTarget: '•••@•••', demoCode: DEMO_CODE ?? JUDGE_CODE ?? '' };
  }),
  route('post', '/auth/reset', ({ body }) => {
    const email = normalise(str(body.identifier));
    if (!DEMO_ACCOUNTS && !isTeamEmail(email)) demoOnly();
    if (!codeOk(body.code)) throw E.validation('কোডটি সঠিক নয়।', 'The code is incorrect.');
    if (str(body.password).length < 8)
      throw E.validation('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', 'Password must be at least 8 characters.');
    if (isTeamEmail(email)) {
      const db = getDb();
      const existing = db.users.find((u) => normalise(u.email ?? '') === email);
      if (existing) {
        existing.password = str(body.password);
        existing.status = 'active';
      } else {
        db.users.push({
          id: `u-team-${email}`,
          name: email.split('@')[0],
          email,
          district: 'dhaka',
          status: 'active',
          roles: [{ role: 'customer', status: 'approved' }],
          defaultWorkspace: 'customer',
          createdAt: new Date().toISOString(),
          password: str(body.password),
        });
      }
      commit();
    }
    return { ok: true };
  }),

  route('post', '/auth/switch-workspace', ({ request, body }) => {
    const user = currentUser(request);
    const ws = str(body.workspace);
    const m = user.roles.find((r) => r.role === ws);
    if (!m || m.status !== 'approved') throw E.denied();
    return {
      ok: true,
      redirectTo: { customer: '/account', partner: '/partner', professional: '/pro', admin: '/admin' }[ws],
    };
  }),

  route('get', '/me/notifications', ({ request }) => {
    const user = currentUser(request);
    return {
      items: getDb()
        .notifications.filter((n) => n.userId === user.id)
        .slice(0, 30),
    };
  }),
  route('post', '/me/notifications/read', ({ request }) => {
    const user = currentUser(request);
    getDb().notifications.forEach((n) => {
      if (n.userId === user.id) n.read = true;
    });
    commit();
    return { ok: true };
  }),
  route('patch', '/me/profile', ({ request, body }) => {
    const user = currentUser(request);
    if (body.name) user.name = str(body.name);
    if (body.district) user.district = str(body.district);
    commit();
    return { ok: true };
  }),
  route('get', '/me/addresses', ({ request }) => ({
    items: getDb().addresses[currentUser(request).id] ?? [],
  })),
  route('post', '/me/addresses', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const list = (db.addresses[user.id] ??= []);
    const a = {
      id: nextId('ad'),
      label: str(body.label),
      recipient: str(body.recipient),
      phone: str(body.phone),
      district: str(body.district),
      area: str(body.area),
      line: str(body.line),
    };
    list.push(a);
    commit();
    return a;
  }),
  route('delete', '/me/addresses/:id', ({ request, params }) => {
    const user = currentUser(request);
    const db = getDb();
    db.addresses[user.id] = (db.addresses[user.id] ?? []).filter((a) => a.id !== params.id);
    commit();
    return { ok: true };
  }),
  route('get', '/me/applications', ({ request }) => ({
    items: getDb().roleApplications.filter((a) => a.userId === currentUser(request).id),
  })),
  route('post', '/me/applications', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const role = str(body.role) as 'partner' | 'professional';
    const existing = user.roles.find((r) => r.role === role);
    if (existing && existing.status !== 'rejected' && existing.status !== 'needs_info') {
      throw E.conflict(
        'এই রোলের জন্য আবেদন আগেই আছে।',
        'You already have this role or an open application for it.',
      );
    }
    const docIds = (body.documentIds as string[]) ?? [];
    const app = {
      id: nextId('ra'),
      userId: user.id,
      applicantName: user.name,
      role,
      subtype: str(body.subtype),
      kind: 'extension' as const,
      status: 'pending' as const,
      profile: (body.profile as Record<string, string>) ?? {},
      documents: docIds.map((id, i) => ({
        id,
        name: `document-${i + 1}.pdf`,
        kind: 'other' as const,
        sizeKb: 500,
        mime: 'application/pdf',
        uploadedAt: new Date().toISOString(),
        scan: 'clean' as const,
      })),
      submittedAt: new Date().toISOString(),
      decisions: [],
    };
    db.roleApplications.unshift(app);
    if (existing) existing.status = 'pending';
    else user.roles.push({ role, status: 'pending', subtype: str(body.subtype) });
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'role_application.submit',
      objectType: 'role_application',
      objectId: app.id,
      detail: `Extension to ${role}`,
    });
    commit();
    return app;
  }),

  route('post', '/uploads', async ({ body }) => {
    const name = str(body.name);
    const size = Number(body.size ?? 0);
    if (size > getDb().systemConfig.maxUploadMb * 1024 * 1024)
      throw E.validation('ফাইল খুব বড়।', 'File is too large.');
    if (/virus|eicar/i.test(name))
      throw new HttpError(
        422,
        'VALIDATION',
        'ম্যালওয়্যার স্ক্যানে ফাইলটি আটকে গেছে।',
        'The file failed the malware scan.',
      );
    return { id: nextId('doc'), name, sizeKb: Math.round(size / 1024), scan: 'clean' };
  }),

  route('post', '/auth/change-password', ({ request, body }) => {
    demoOnly();
    const user = currentUser(request);
    const current = str(body.currentPassword);
    const next = str(body.newPassword);
    if (!current || user.password !== current)
      throw new HttpError(401, 'UNAUTHENTICATED', 'বর্তমান পাসওয়ার্ড সঠিক নয়।', 'Current password is incorrect.');
    if (next.length < 8)
      throw E.validation('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', 'New password must be at least 8 characters.');
    if (next === current)
      throw E.validation('নতুন পাসওয়ার্ড আগেরটির থেকে আলাদা হতে হবে।', 'New password must differ from the current one.');
    user.password = next;
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'auth.password_change',
      objectType: 'user',
      objectId: user.id,
      detail: 'Own password changed',
    });
    commit();
    return { ok: true };
  }),

  route('get', '/me/stats', ({ request }) => {
    const user = currentUser(request);
    const db = getDb();
    const rfqIds = db.rfqs.filter((r) => r.customerId === user.id).map((r) => r.id);
    return {
      inquiries: rfqIds.length,
      newQuotations: db.quotations.filter((q) => rfqIds.includes(q.rfqId) && q.status === 'sent').length,
      activeOrders: db.orders.filter(
        (o) => o.customerId === user.id && !['delivered', 'cancelled', 'refunded'].includes(o.status),
      ).length,
      saved: (db.saved[user.id] ?? []).length,
    };
  }),
];
