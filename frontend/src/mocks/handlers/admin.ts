import type { MembershipStatus } from '@/contracts';
import type { Workspace } from '@/contracts';
import { membershipMachine, productMachine } from '@/domain/machines';
import { commit, getDb, nextId, notify, writeAudit } from '../db';
import { E, num, paginate, requireRole, route, str } from '../http';
import { missingSpecs } from './workspaces';
import { rng } from '../fixtures/time';

/**
 * Mock mirror of backend enforcement: main admin (super_admin policy or no
 * sub-admin record) may do everything; a sub-admin only the permissions in
 * their policy. Sub-admin/policy management is main-only, never delegable.
 */
const PERM_ALIASES: Record<string, string[]> = {
  'applications.decide': ['applications.read', 'documents.read'],
  'moderation.decide': ['products.read', 'products.moderate'],
  'orders.read': ['rfqs.read', 'orders.intervene'],
  'ecosystem.read': ['rfqs.read'],
};
const admin = (request: Request, perm?: string) => {
  const user = requireRole(request, 'admin').user;
  const db = getDb();
  const sub = db.subAdmins.find((x) => x.active && x.email === user.email);
  if (!sub || sub.policy === 'super_admin') return user; // main admin
  const granted = db.policies.find((x) => x.id === sub.policy)?.permissions ?? [];
  const ok =
    // Overview stats are the sub-admin home screen; the UI only renders granted sections.
    // (Backend should return permission-scoped stats — see PR notes.)
    (perm === 'overview.read' && granted.length > 0) ||
    (!!perm &&
    perm !== 'sub_admins.manage' &&
    (granted.includes('*') || granted.includes(perm) || (PERM_ALIASES[perm] ?? []).some((a) => granted.includes(a))));
  if (!ok) throw E.denied();
  return user;
};
const DECISION_TEXT: Record<string, { bn: string; en: string }> = {
  approved: { bn: 'অনুমোদিত', en: 'approved' },
  rejected: { bn: 'প্রত্যাখ্যাত', en: 'rejected' },
  needs_info: { bn: 'আরও তথ্য প্রয়োজন', en: 'needs more information' },
  suspended: { bn: 'সাসপেন্ডেড', en: 'suspended' },
};

export const adminHandlers = [
  route('get', '/admin/stats', ({ request }) => {
    admin(request, 'overview.read');
    const db = getDb();
    const apps = db.roleApplications.filter((a) => a.status === 'pending');
    const moderation = db.products.filter((p) => ['submitted', 'in_review'].includes(p.status)).length;
    return {
      users: db.users.length,
      partners: db.partners.filter((p) => p.verification === 'approved').length,
      professionals: db.professionals.filter((p) => p.verification === 'approved').length,
      pendingReview: apps.length + moderation,
      queues: {
        partner: apps.filter((a) => a.role === 'partner' && a.kind === 'initial').length,
        professional: apps.filter((a) => a.role === 'professional' && a.kind === 'initial').length,
        extension: apps.filter((a) => a.kind === 'extension').length,
        moderation,
      },
      system: {
        api: db.settings.failureRate > 0.3 ? 'degraded' : 'ok',
        pendingJobs: moderation,
        securityEvents: db.audit.filter((a) => a.action.includes('suspend') || a.action.includes('denied'))
          .length,
        lastBackup: new Date(Date.now() - 3 * 3_600_000).toISOString(),
      },
    };
  }),
  route('get', '/admin/users', ({ request, url }) => {
    admin(request, 'users.read');
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const role = url.searchParams.get('role');
    const status = url.searchParams.get('status');
    const subtype = url.searchParams.get('subtype');
    const items = getDb()
      .users.filter(
        (u) =>
          (!q || `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(q)) &&
          (!role || u.roles.some((r) => r.role === role)) &&
          (!subtype || u.roles.some((r) => r.subtype === subtype)) &&
          (!status || u.status === status || u.roles.some((r) => r.status === status)),
      )
      .map(({ password: _pw, ...u }) => u);
    return paginate(items, url, 20);
  }),
  route('get', '/admin/users/:id', ({ request, params }) => {
    admin(request, 'users.read');
    const db = getDb();
    const u = db.users.find((x) => x.id === params.id);
    if (!u) throw E.notFound();
    const { password: _pw, ...user } = u;
    return {
      user,
      applications: db.roleApplications.filter((a) => a.userId === u.id),
      audit: db.audit.filter((a) => a.objectId === u.id || a.actorId === u.id).slice(0, 20),
    };
  }),
  route('post', '/admin/users/:id/status', ({ request, params, body }) => {
    const me = admin(request, 'users.suspend');
    const u = getDb().users.find((x) => x.id === params.id);
    if (!u) throw E.notFound();
    const reason = str(body.reason).trim();
    if (reason.length < 5) throw E.validation('কারণ লিখুন।', 'A reason is required.');
    const to = str(body.status) as 'active' | 'suspended';
    if (u.id === me.id)
      throw E.conflict('নিজের অ্যাকাউন্ট সাসপেন্ড করা যায় না।', 'You cannot suspend your own account.');
    u.status = to;
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: to === 'suspended' ? 'user.suspend' : 'user.reinstate',
      objectType: 'user',
      objectId: u.id,
      detail: reason,
    });
    commit();
    return { ok: true };
  }),
  route('post', '/admin/users/:id/roles', ({ request, params, body }) => {
    const me = admin(request, 'users.suspend');
    const u = getDb().users.find((x) => x.id === params.id);
    if (!u) throw E.notFound();
    const role = str(body.role);
    const m = u.roles.find((r) => r.role === role);
    if (!m) throw E.notFound();
    const to = str(body.status) as MembershipStatus;
    const t = membershipMachine.transition(m.status, to, 'admin', {
      actorId: me.id,
      actorName: me.name,
      objectId: u.id,
      detail: `${role}: ${str(body.reason)}`,
    });
    m.status = t.state;
    m.reason = str(body.reason);
    if (to === 'approved' && !u.defaultWorkspace) u.defaultWorkspace = role as Workspace;
    writeAudit({
      ...t.audit,
      action: `role_membership.${to === 'approved' ? 'reinstate' : 'suspend'}`,
      detail: `${role}: ${str(body.reason)}`,
    });
    commit();
    return { ok: true };
  }),
  route('get', '/admin/applications', ({ request, url }) => {
    admin(request, 'applications.decide');
    const role = url.searchParams.get('role');
    const status = url.searchParams.get('status');
    const kind = url.searchParams.get('kind');
    return paginate(
      getDb()
        .roleApplications.filter(
          (a) => (!role || a.role === role) && (!status || a.status === status) && (!kind || a.kind === kind),
        )
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      url,
      20,
    );
  }),
  route('get', '/admin/applications/:id', ({ request, params }) => {
    admin(request, 'applications.decide');
    const a = getDb().roleApplications.find((x) => x.id === params.id);
    if (!a) throw E.notFound();
    return a;
  }),
  route('post', '/admin/applications/:id/decision', ({ request, params, body }) => {
    const me = admin(request, 'applications.decide');
    const db = getDb();
    const a = db.roleApplications.find((x) => x.id === params.id);
    if (!a) throw E.notFound();
    const decision = str(body.decision) as MembershipStatus;
    const reason = str(body.reason).trim();
    if (reason.length < 5)
      throw E.validation('প্রতিটি সিদ্ধান্তের কারণ প্রয়োজন।', 'Every decision needs a reason.');
    const checklist = (body.checklist as string[]) ?? [];
    if (decision === 'approved' && checklist.length < 4)
      throw E.validation(
        'অনুমোদনের আগে চেকলিস্টের চারটি ঘর পূরণ করুন।',
        'Tick all four checklist items before approving.',
      );
    const t = membershipMachine.transition(a.status, decision, 'admin', {
      actorId: me.id,
      actorName: me.name,
      objectId: a.id,
      detail: `${a.applicantName} → ${a.role} ${decision}. Reason: ${reason}`,
    });
    a.status = t.state;
    a.decisions.push({ status: t.state, reason, by: me.name, at: new Date().toISOString() });
    const u = db.users.find((x) => x.id === a.userId);
    if (u) {
      let m = u.roles.find((r) => r.role === a.role);
      if (!m) {
        m = { role: a.role, status: 'pending', subtype: a.subtype };
        u.roles.push(m);
      }
      m.status = t.state;
      m.reason = reason;
      if (t.state === 'approved') {
        // Create / approve the public profile tied to the membership.
        if (a.role === 'partner') {
          let p = db.partners.find((x) => x.id === m!.profileId);
          if (!p) {
            p = {
              id: nextId('pa'),
              slug: (a.profile.legalName ?? a.applicantName).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
              name: a.profile.legalName ?? a.applicantName,
              type: (a.subtype as 'dealer') || 'dealer',
              verification: 'approved',
              district: a.profile.district ?? 'dhaka',
              area: a.profile.area ?? '',
              about: { bn: a.profile.description ?? '', en: a.profile.description ?? '' },
              rating: 0,
              reviewCount: 0,
              branches: [],
              brands: [],
              coverageDistricts: [a.profile.district ?? 'dhaka'],
              contact: { phone: a.profile.contactPhone ?? '', email: u.email ?? '' },
              swatch: { base: '#EEF1F4', accent: '#B95408', pattern: 'plain' },
              joinedAt: new Date().toISOString(),
            };
            db.partners.push(p);
            m.profileId = p.id;
          }
          p.verification = 'approved';
        } else if (a.role === 'professional') {
          const p = db.professionals.find((x) => x.id === m!.profileId);
          if (p) p.verification = 'approved';
        }
        if (!u.defaultWorkspace) u.defaultWorkspace = a.role;
      } else if (a.role === 'partner') {
        const p = db.partners.find((x) => x.id === m!.profileId);
        if (p) p.verification = t.state;
      }
      notify(
        u.id,
        'verification',
        {
          bn: `আবেদন ${DECISION_TEXT[t.state]?.bn ?? t.state}`,
          en: `Application ${DECISION_TEXT[t.state]?.en ?? t.state}`,
        },
        { bn: `কারণ: ${reason}`, en: `Reason: ${reason}` },
        a.role === 'partner' ? '/partner' : '/pro',
      );
    }
    writeAudit(t.audit);
    commit();
    return a;
  }),
  /** Private documents open only via short-lived signed URLs from the API. */
  route('get', '/admin/documents/:id/url', ({ request, params }) => {
    const me = admin(request, 'applications.decide');
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'document.view',
      objectType: 'document',
      objectId: params.id,
      detail: 'Signed URL issued (5 min)',
    });
    commit();
    return {
      url: `/design/27_Shared_Design_System.svg?sig=${Math.random().toString(36).slice(2)}&doc=${params.id}`,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    };
  }),

  route('get', '/admin/moderation', ({ request, url }) => {
    admin(request, 'moderation.decide');
    const db = getDb();
    const status = url.searchParams.get('status');
    const items = db.products
      .filter((p) =>
        status ? p.status === status : ['submitted', 'in_review', 'needs_changes'].includes(p.status),
      )
      .map((p) => ({
        id: p.id,
        productId: p.id,
        productName: p.name,
        partnerId: p.partnerId,
        partnerName: db.partners.find((x) => x.id === p.partnerId)?.name ?? '',
        status: p.status,
        submittedAt: p.createdAt,
        missingSpecs: missingSpecs(p),
        swatch: p.swatch,
        notes: '',
      }));
    return paginate(items, url, 20);
  }),
  route('get', '/admin/moderation/:id', ({ request, params }) => {
    admin(request, 'moderation.decide');
    const db = getDb();
    const p = db.products.find((x) => x.id === params.id);
    if (!p) throw E.notFound();
    return {
      product: p,
      partner: db.partners.find((x) => x.id === p.partnerId),
      brand: db.brands.find((b) => b.id === p.brandId),
      category: db.categories.find((c) => c.id === p.categoryId),
      missing: missingSpecs(p),
      history: db.audit.filter((a) => a.objectId === p.id),
    };
  }),
  route('post', '/admin/moderation/:id/decision', ({ request, params, body }) => {
    const me = admin(request, 'moderation.decide');
    const db = getDb();
    const p = db.products.find((x) => x.id === params.id);
    if (!p) throw E.notFound();
    const reason = str(body.reason).trim();
    if (reason.length < 5) throw E.validation('কারণ লিখুন।', 'A reason is required.');
    if (p.status === 'submitted') {
      const s = productMachine.transition('submitted', 'in_review', 'admin', {
        actorId: me.id,
        actorName: me.name,
        objectId: p.id,
      });
      p.status = s.state;
      writeAudit(s.audit);
    }
    const to = str(body.decision) as 'published' | 'rejected' | 'needs_changes' | 'suspended' | 'unpublished';
    if (to === 'published' && missingSpecs(p).length)
      throw E.validation(
        'অসম্পূর্ণ স্পেসিফিকেশনসহ প্রকাশ করা যাবে না।',
        'Cannot publish with incomplete specifications.',
        { missing: missingSpecs(p) },
      );
    const t = productMachine.transition(p.status, to, 'admin', {
      actorId: me.id,
      actorName: me.name,
      objectId: p.id,
      detail: reason,
    });
    p.status = t.state;
    writeAudit(t.audit);
    const pu = db.users.find((u) => u.roles.some((r) => r.profileId === p.partnerId));
    if (pu)
      notify(
        pu.id,
        'system',
        { bn: 'পণ্য মডারেশন', en: 'Product moderation' },
        { bn: `${p.name.bn}: ${t.state} — ${reason}`, en: `${p.name.en}: ${t.state} — ${reason}` },
        '/partner/products',
      );
    commit();
    return p;
  }),
  route('get', '/admin/catalog', ({ request }) => {
    admin(request, 'catalog.edit');
    const db = getDb();
    return {
      categories: db.categories,
      brands: db.brands,
      attributes: [
        {
          id: 'at-1',
          key: 'finish',
          name: { bn: 'ফিনিশ', en: 'Finish' },
          values: ['Glossy', 'Matt', 'Satin', 'Rustic', 'Polished', 'Textured'],
        },
        {
          id: 'at-2',
          key: 'pei',
          name: { bn: 'PEI রেটিং', en: 'PEI rating' },
          values: ['PEI 1', 'PEI 2', 'PEI 3', 'PEI 4', 'PEI 5'],
        },
        {
          id: 'at-3',
          key: 'slip',
          name: { bn: 'স্লিপ রেজিস্ট্যান্স', en: 'Slip resistance' },
          values: ['R9', 'R10', 'R11', 'R12'],
        },
      ],
    };
  }),
  route('post', '/admin/brands', ({ request, body }) => {
    const me = admin(request, 'catalog.edit');
    const b = {
      id: nextId('b'),
      name: str(body.name),
      origin: str(body.origin, 'Bangladesh'),
      verified: !!body.verified,
    };
    if (!b.name) throw E.validation('নাম দিন।', 'Name is required.');
    getDb().brands.push(b);
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'brand.create',
      objectType: 'brand',
      objectId: b.id,
      detail: b.name,
    });
    commit();
    return b;
  }),
  route('post', '/admin/categories', ({ request, body }) => {
    const me = admin(request, 'catalog.edit');
    const c = {
      id: nextId('c'),
      slug: str(body.slug),
      group: 'tiles' as const,
      name: { bn: str(body.nameBn), en: str(body.nameEn) },
      swatch: { base: '#EEF1F4', accent: '#B95408', pattern: 'plain' as const },
    };
    if (!c.slug || !c.name.bn || !c.name.en) throw E.validation('সব ঘর পূরণ করুন।', 'Fill in every field.');
    getDb().categories.push(c);
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'category.create',
      objectType: 'category',
      objectId: c.id,
      detail: c.name.en,
    });
    commit();
    return c;
  }),
  route('get', '/admin/rfqs', ({ request, url }) => {
    admin(request, 'orders.read');
    const db = getDb();
    return paginate(
      db.rfqs.map((r) => ({ ...r, quotations: db.quotations.filter((q) => q.rfqId === r.id).length })),
      url,
      20,
    );
  }),
  route('get', '/admin/orders', ({ request, url }) => {
    admin(request, 'orders.read');
    const s = url.searchParams.get('status');
    return paginate(
      getDb().orders.filter((o) => !s || o.status === s),
      url,
      20,
    );
  }),
  route('get', '/admin/reports', ({ request, url }) => {
    admin(request, 'reports.read');
    const period = url.searchParams.get('period') ?? 'monthly';
    const n = period === 'weekly' ? 8 : period === 'quarterly' ? 4 : 6;
    const r = rng(period.length * 13);
    const labels = Array.from({ length: n }, (_, i) => {
      const d = new Date();
      if (period === 'weekly') d.setDate(d.getDate() - (n - 1 - i) * 7);
      else d.setMonth(d.getMonth() - (n - 1 - i) * (period === 'quarterly' ? 3 : 1));
      return period === 'weekly' ? d.toISOString().slice(5, 10) : d.toISOString().slice(0, 7);
    });
    return {
      period,
      points: labels.map((label, i) => ({
        label,
        visits: Math.round(12000 + i * 1800 + r() * 3000),
        rfqs: Math.round(180 + i * 22 + r() * 40),
        orders: Math.round(60 + i * 9 + r() * 20),
        responseRate: Math.round(72 + i * 2 + r() * 6),
      })),
    };
  }),
  route('get', '/admin/homepage', ({ request }) => {
    admin(request, 'content.edit');
    return getDb().homepage;
  }),
  route('put', '/admin/homepage', ({ request, body }) => {
    const me = admin(request, 'content.edit');
    const db = getDb();
    if (Array.isArray(body.sections))
      db.homepage.sections = (body.sections as typeof db.homepage.sections).map((s, i) => ({
        ...s,
        order: i + 1,
      }));
    if (Array.isArray(body.promos)) db.homepage.promos = body.promos as typeof db.homepage.promos;
    if (Array.isArray(body.stats)) db.homepage.stats = body.stats as typeof db.homepage.stats;
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'content.homepage_update',
      objectType: 'homepage',
      objectId: 'home',
      detail: Object.keys(body).join(', '),
    });
    commit();
    return db.homepage;
  }),
  route('get', '/admin/config', ({ request }) => {
    admin(request, 'config.edit');
    return getDb().systemConfig;
  }),
  route('put', '/admin/config', ({ request, body }) => {
    const me = admin(request, 'config.edit');
    const db = getDb();
    for (const k of [
      'rfqExpiryDays',
      'quotationValidityDays',
      'issueWindowDays',
      'moderationSlaHours',
      'maxUploadMb',
    ] as const)
      if (body[k] !== undefined) db.systemConfig[k] = num(body[k], db.systemConfig[k]);
    if (body.mfaRequiredForAdmins !== undefined)
      db.systemConfig.mfaRequiredForAdmins = !!body.mfaRequiredForAdmins;
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'system.config_update',
      objectType: 'config',
      objectId: 'system',
      detail: JSON.stringify(body),
    });
    commit();
    return db.systemConfig;
  }),
  route('get', '/admin/sub-admins', ({ request }) => {
    admin(request, 'sub_admins.manage');
    const db = getDb();
    return { items: db.subAdmins, policies: db.policies };
  }),
  route('post', '/admin/sub-admins', ({ request, body }) => {
    const me = admin(request, 'sub_admins.manage');
    const db = getDb();
    const s = {
      id: nextId('sa'),
      name: str(body.name),
      email: str(body.email),
      policy: str(body.policy, 'verifier'),
      active: true,
    };
    if (!s.name || !s.email.includes('@'))
      throw E.validation('নাম ও ইমেইল দিন।', 'Name and email are required.');
    db.subAdmins.push(s);
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'permission.sub_admin_create',
      objectType: 'sub_admin',
      objectId: s.id,
      detail: `${s.email} → ${s.policy}`,
    });
    commit();
    return s;
  }),
  route('patch', '/admin/sub-admins/:id', ({ request, params, body }) => {
    const me = admin(request, 'sub_admins.manage');
    const s = getDb().subAdmins.find((x) => x.id === params.id);
    if (!s) throw E.notFound();
    if (body.policy) s.policy = str(body.policy);
    if (body.active !== undefined) s.active = !!body.active;
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'permission.change',
      objectType: 'sub_admin',
      objectId: s.id,
      detail: JSON.stringify(body),
    });
    commit();
    return s;
  }),
  route('put', '/admin/policies/:id', ({ request, params, body }) => {
    const me = admin(request, 'sub_admins.manage');
    const p = getDb().policies.find((x) => x.id === params.id);
    if (!p) throw E.notFound();
    if (p.id === 'super_admin')
      throw E.conflict('সুপার অ্যাডমিন নীতি পরিবর্তন করা যায় না।', 'The super admin policy cannot be changed.');
    p.permissions = (body.permissions as string[]) ?? p.permissions;
    writeAudit({
      actorId: me.id,
      actorName: me.name,
      action: 'permission.policy_update',
      objectType: 'policy',
      objectId: p.id,
      detail: p.permissions.join(', '),
    });
    commit();
    return p;
  }),
  route('get', '/admin/audit', ({ request, url }) => {
    admin(request, 'audit.read');
    const actor = (url.searchParams.get('actor') ?? '').toLowerCase();
    const action = url.searchParams.get('action') ?? '';
    const objectType = url.searchParams.get('objectType') ?? '';
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const items = getDb().audit.filter(
      (a) =>
        (!actor || a.actorName.toLowerCase().includes(actor)) &&
        (!action || a.action.includes(action)) &&
        (!objectType || a.objectType === objectType) &&
        (!from || a.at >= from) &&
        (!to || a.at <= `${to}T23:59:59Z`),
    );
    return paginate(items, url, 25);
  }),
  route('get', '/admin/leads', ({ request, url }) => {
    admin(request, 'leads.manage');
    return paginate(getDb().leads, url, 20);
  }),
  route('patch', '/admin/leads/:id', ({ request, params, body }) => {
    admin(request, 'leads.manage');
    const l = getDb().leads.find((x) => x.id === params.id);
    if (!l) throw E.notFound();
    l.status = str(body.status, l.status) as typeof l.status;
    commit();
    return l;
  }),
];
