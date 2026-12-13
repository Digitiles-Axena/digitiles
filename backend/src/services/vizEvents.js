// Visualizer analytics (documentation/visualizer/06-data-api-assets.md, "Analytics"). Events carry a random
// per-browser-session id and a product id, never a user: counts can't be traced back to a customer.

const TYPES = ['TRY', 'SAVE', 'SHARE', 'RFQ', 'CART'];
const MAX_EVENTS = 50;
const SESSION_RE = /^[A-Za-z0-9_-]{16,64}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;
const TOP_PRODUCTS = 20;

const lower = (t) => t.toLowerCase();

/** Validates an events body (an object, or its JSON text). Returns { error } or { data: { sessionHash, events } }. */
function parseEventsBody(raw) {
  let b = raw;
  if (typeof raw === 'string') {
    try {
      b = JSON.parse(raw);
    } catch {
      return { error: 'The body is not valid JSON' };
    }
  }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: 'The body must be a JSON object' };
  if (typeof b.sessionHash !== 'string' || !SESSION_RE.test(b.sessionHash)) {
    return { error: 'sessionHash must be 16 to 64 letters, digits, - or _' };
  }
  if (!Array.isArray(b.events) || b.events.length === 0 || b.events.length > MAX_EVENTS) {
    return { error: `events must be a list of 1 to ${MAX_EVENTS}` };
  }
  const seen = new Set();
  const events = [];
  for (const [i, e] of b.events.entries()) {
    const type = typeof e?.type === 'string' ? e.type.toUpperCase() : null;
    if (!TYPES.includes(type)) return { error: `events[${i}].type must be one of: ${TYPES.join(', ')}` };
    const productId = e.productId === undefined || e.productId === null ? null : Number(e.productId);
    if (productId !== null && !(Number.isInteger(productId) && productId > 0)) {
      return { error: `events[${i}].productId must be a product id or null` };
    }
    const key = `${type}:${productId}`;
    if (seen.has(key)) continue; // the same event twice in one batch counts once
    seen.add(key);
    events.push({ type, productId });
  }
  return { data: { sessionHash: b.sessionHash, events } };
}

/** Stores events; ids of products that do not exist are dropped (stored without a product). */
async function recordEvents(prisma, { sessionHash, events }) {
  const ids = [...new Set(events.map((e) => e.productId).filter((id) => id !== null))];
  const known = ids.length
    ? new Set((await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((p) => p.id))
    : new Set();
  const data = events.map((e) => ({
    type: e.type,
    productId: e.productId !== null && known.has(e.productId) ? e.productId : null,
    sessionHash,
  }));
  await prisma.visualizerEvent.createMany({ data });
  return data.length;
}

/** Reads ?from=&to= (YYYY-MM-DD, inclusive). Default: the last 30 days. Returns { error } or { data: { from, to } }. */
function parseRange(q, now = new Date()) {
  const day = (s) => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(`${s}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
  };
  let to;
  if (q.to !== undefined) {
    const d = day(q.to);
    if (!d) return { error: 'to must be a date as YYYY-MM-DD' };
    to = new Date(d.getTime() + DAY_MS - 1);
  } else {
    to = now;
  }
  let from;
  if (q.from !== undefined) {
    from = day(q.from);
    if (!from) return { error: 'from must be a date as YYYY-MM-DD' };
  } else {
    from = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) - (DEFAULT_DAYS - 1) * DAY_MS);
  }
  if (from > to) return { error: 'from must not be after to' };
  if (to - from > MAX_DAYS * DAY_MS) return { error: `The range can be at most ${MAX_DAYS} days` };
  return { data: { from, to } };
}

const emptyCounts = (types) => Object.fromEntries(types.map((t) => [lower(t), 0]));

/**
 * Totals and per-product counts for a date range. With `productIds`, only those products (a partner's own); the
 * platform view (no `productIds`) also counts sessions and sessions that went on to a quotation or the cart.
 */
async function visualizerStats(prisma, { from, to, productIds = null }) {
  const types = productIds ? ['TRY', 'SAVE', 'RFQ', 'CART'] : TYPES;
  const where = {
    createdAt: { gte: from, lte: to },
    type: { in: types },
    ...(productIds && { productId: { in: productIds } }),
  };
  const byProduct = await prisma.visualizerEvent.groupBy({
    by: ['productId', 'type'],
    where,
    _count: { _all: true },
  });

  const totals = emptyCounts(types);
  const perProduct = new Map();
  for (const row of byProduct) {
    totals[lower(row.type)] += row._count._all;
    if (row.productId === null) continue;
    if (!perProduct.has(row.productId)) perProduct.set(row.productId, emptyCounts(types));
    perProduct.get(row.productId)[lower(row.type)] += row._count._all;
  }

  const ranked = [...perProduct.entries()]
    .sort(([a, x], [b, y]) => y.try - x.try || y.rfq + y.cart - (x.rfq + x.cart) || a - b)
    .slice(0, TOP_PRODUCTS);
  const names = ranked.length
    ? await prisma.product.findMany({
        where: { id: { in: ranked.map(([id]) => id) } },
        select: { id: true, name: true, brand: true },
      })
    : [];
  const nameOf = new Map(names.map((p) => [p.id, p]));
  const products = ranked.map(([id, counts]) => ({
    productId: id,
    name: nameOf.get(id)?.name ?? null,
    brand: nameOf.get(id)?.brand ?? null,
    ...counts,
  }));

  const out = { from: from.toISOString(), to: to.toISOString(), totals, products };
  if (!productIds) {
    // One row per session and event type, so the number of rows stays small next to the number of events.
    const bySession = await prisma.visualizerEvent.groupBy({
      by: ['sessionHash', 'type'],
      where,
      _count: { _all: true },
    });
    const sessions = new Set();
    const converting = new Set();
    for (const row of bySession) {
      sessions.add(row.sessionHash);
      if (row.type === 'RFQ' || row.type === 'CART') converting.add(row.sessionHash);
    }
    out.sessions = sessions.size;
    out.convertingSessions = converting.size;
  }
  return out;
}

module.exports = { TYPES, MAX_EVENTS, parseEventsBody, recordEvents, parseRange, visualizerStats };
