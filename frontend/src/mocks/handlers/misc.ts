import { commit, getDb, nextId, resetDb, writeAudit } from '../db';
import { E, isPublic, num, paginate, route, str, toCard } from '../http';
import { queryProducts } from './catalog';
import { calculate, defaultWastage } from '@/domain/calculator';

/** Exact model IDs per stage (Section 11). The mock never calls a model. */
export const AI_MODELS = {
  guard: 'meta-llama/Llama-Guard-3-1B',
  embed: 'BAAI/bge-base-en-v1.5',
  generate: 'meta-llama/Llama-3.2-3B-Instruct',
} as const;
const BLOCKED = /(hack|password|পাসওয়ার্ড|bomb|বোমা|phone number of|ফোন নম্বর দাও|nid|জাতীয় পরিচয়)/i;
const QTY = /(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/;
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const ascii = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

export const miscHandlers = [
  route('get', '/content/homepage', () => getDb().homepage),
  route('get', '/content/posts', ({ url }) => {
    const kind = url.searchParams.get('kind');
    return paginate(
      getDb()
        .posts.filter((p) => !kind || p.kind === kind)
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
      url,
      20,
    );
  }),
  route('get', '/content/posts/:slug', ({ params }) => {
    const p = getDb().posts.find((x) => x.slug === params.slug);
    if (!p) throw E.notFound();
    return p;
  }),
  route('post', '/leads', ({ body }) => {
    const db = getDb();
    const lead = {
      id: nextId('ld'),
      name: str(body.name),
      phone: str(body.phone),
      district: str(body.district),
      preferredTime: str(body.preferredTime),
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    if (lead.name.length < 2 || lead.phone.length < 10)
      throw E.validation('নাম ও মোবাইল নম্বর দিন।', 'Name and mobile number are required.');
    db.leads.unshift(lead);
    writeAudit({
      actorId: 'public',
      actorName: 'public',
      action: 'lead.create',
      objectType: 'lead',
      objectId: lead.id,
      detail: `Callback request (${lead.district})`,
    });
    commit();
    return { ok: true, id: lead.id };
  }),
  route('post', '/support', ({ body }) => ({
    ok: true,
    ticket: `SUP-${Math.floor(1000 + Math.random() * 9000)}`,
    topic: str(body.topic),
  })),
  route('post', '/newsletter', ({ body }) => {
    if (!str(body.email).includes('@')) throw E.validation('সঠিক ইমেইল দিন।', 'Enter a valid email.');
    return { ok: true };
  }),

  /**
   * Mocked AI endpoint: canned, grounded answers with citations + model IDs per stage,
   * refusal and error responses. Prices/specs come only from published verified listings.
   */
  route('post', '/ai/ask', ({ body }) => {
    const question = str(body.question).slice(0, 500);
    const locale = str(body.locale, 'bn') === 'en' ? 'en' : 'bn';
    const base = {
      id: nextId('ai'),
      models: AI_MODELS,
      beta: true as const,
      citations: [],
      products: [],
      estimate: null,
    };
    if (!question.trim()) throw E.validation('প্রশ্ন লিখুন।', 'Write a question.');
    if (/__error__/.test(question))
      return new Response(
        JSON.stringify({
          code: 'SERVER_ERROR',
          message: { bn: 'AI সেবা এখন উপলব্ধ নয়।', en: 'The AI service is unavailable right now.' },
        }),
        { status: 503, headers: { 'content-type': 'application/json' } },
      );
    if (BLOCKED.test(question)) {
      return {
        ...base,
        status: 'refused',
        text: {
          bn: 'দুঃখিত, এই অনুরোধে সাহায্য করা যাবে না। আমি শুধু যাচাইকৃত পণ্য, পরিমাণ ও বাজেট নিয়ে উত্তর দিই।',
          en: 'Sorry, I can’t help with that request. I only answer about verified products, quantities and budgets.',
        },
      };
    }
    const q = ascii(question);
    const m = q.match(QTY);
    if (m && /(box|বক্স|কত|how many|পরিমাণ|tile|টাইল)/i.test(q)) {
      const [l, w] = [Number(m[1]), Number(m[2])];
      const wastage = defaultWastage('straight');
      const r = calculate({
        unit: 'ft',
        length: l,
        width: w,
        deductions: 0,
        tileWidthMm: 600,
        tileLengthMm: 600,
        piecesPerBox: 4,
        wastagePct: wastage,
      });
      const alpine = getDb().products.find((p) => p.id === 'pr-alpine' && isPublic(p));
      const budget = alpine ? r.boxes * alpine.variants[0].pricePerBox : undefined;
      return {
        ...base,
        status: 'answered',
        estimate: { areaSqft: r.netAreaSqft, wastagePct: wastage, boxes: r.boxes, budgetPaisa: budget },
        text: {
          bn: `${l}×${w} ফুট মেঝে = ${r.netAreaSqft} sq.ft। সোজা লেআউটে ${wastage}% অপচয় ধরে ৬০০×৬০০ টাইলের (প্রতি বক্সে ৪ পিস) জন্য ${r.boxes} বক্স লাগবে। এটি নির্ধারিত ক্যালকুলেটরের হিসাব, কোটেশন নয়।`,
          en: `A ${l}×${w} ft floor is ${r.netAreaSqft} sq.ft. With ${wastage}% wastage for a straight layout, 600×600 tiles (4 per box) need ${r.boxes} boxes. This comes from the deterministic calculator, not a quotation.`,
        },
        citations: alpine
          ? [
              {
                productId: alpine.id,
                slug: alpine.slug,
                label: `${alpine.name[locale]} — price`,
                chunk: 'price' as const,
              },
            ]
          : [],
        products: alpine ? [toCard(alpine)] : [],
      };
    }
    const found = queryProducts(new URL(`http://x/?q=${encodeURIComponent(question)}`)).slice(0, 3);
    if (!found.length) {
      return {
        ...base,
        status: 'refused',
        text: {
          bn: 'যাচাইকৃত তালিকায় এর উত্তর দেওয়ার মতো তথ্য পাইনি, তাই অনুমান করে বলছি না। মার্কেটপ্লেসে সার্চ করে দেখুন।',
          en: 'I couldn’t find verified listings that answer this, so I won’t guess. Try searching the marketplace.',
        },
      };
    }
    const lines = found.map(
      (p) =>
        `• ${p.name[locale]} — ${p.variants[0].size}, ${p.variants[0].finish}, ৳${(p.variants[0].pricePerBox / 100).toLocaleString('en-IN')}/${p.variants[0].unit}${p.specs.slipResistance ? `, ${p.specs.slipResistance}` : ''}`,
    );
    return {
      ...base,
      status: 'answered',
      text: {
        bn: `যাচাইকৃত তালিকা থেকে উপযুক্ত পণ্য:\n${lines.join('\n')}\nপ্রতিটি তথ্যের উৎস নিচে দেওয়া আছে।`,
        en: `Matching verified listings:\n${lines.join('\n')}\nEach fact links to its source listing below.`,
      },
      citations: found.flatMap((p) => [
        { productId: p.id, slug: p.slug, label: `${p.name[locale]} — record`, chunk: 'record' as const },
        { productId: p.id, slug: p.slug, label: `${p.name[locale]} — price`, chunk: 'price' as const },
      ]),
      products: found.map(toCard),
    };
  }),

  // Dev-only controls
  route('get', '/dev/settings', () => getDb().settings),
  route('put', '/dev/settings', ({ body }) => {
    const s = getDb().settings;
    s.latencyMs = Math.max(0, Math.min(5000, num(body.latencyMs, s.latencyMs)));
    s.failureRate = Math.max(0, Math.min(1, num(body.failureRate, s.failureRate)));
    commit();
    return s;
  }),
  route('post', '/dev/reset', () => {
    resetDb();
    return { ok: true };
  }),
];
