// Test helpers: an in-memory stand-in for the Prisma client and R2, injected through the module cache
// before the app is loaded. Only the calls the visualizer and catalog routes make are implemented.
const path = require('path');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';
process.env.FRONTEND_URL = 'http://localhost:3000';

function createDb() {
  return {
    products: [],
    categories: [],
    listings: [],
    assets: [],
    faces: [],
    users: [],
    designs: [],
    events: [],
    seq: { asset: 0, face: 0, design: 0, event: 0 },
  };
}

function createFakePrisma(db) {
  const now = () => new Date();
  const withAsset = (a, include) => {
    if (!a) return null;
    const out = { ...a };
    if (include?.faces) out.faces = db.faces.filter((f) => f.assetId === a.id).sort((x, y) => x.index - y.index);
    if (include?.product) out.product = db.products.find((p) => p.id === a.productId) || null;
    if (include?.uploader) {
      const u = db.users.find((x) => x.id === a.uploadedById);
      out.uploader = u ? { id: u.id, username: u.username } : null;
    }
    return out;
  };
  const approvedAssets = (productId) =>
    db.assets
      .filter((a) => a.productId === productId && a.status === 'APPROVED')
      .filter((a) => db.faces.some((f) => f.assetId === a.id))
      .sort((x, y) => y.updatedAt - x.updatedAt)
      .slice(0, 1)
      .map((a) => withAsset(a, { faces: true }));
  const matchAsset = (a, where = {}) =>
    Object.entries(where).every(([k, v]) => a[k] === v);

  const pick = (row, select) =>
    select ? Object.fromEntries(Object.keys(select).filter((k) => select[k]).map((k) => [k, row[k] ?? null])) : { ...row };
  const designMatch = (d, where = {}) =>
    Object.entries(where).every(([k, v]) => d[k] === v);
  // Plain values, { in }, and { gte, lte } — what the visualizer event queries use.
  const fieldMatch = (value, cond) => {
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if (cond.in && !cond.in.includes(value)) return false;
      if (cond.gte !== undefined && !(value >= cond.gte)) return false;
      if (cond.lte !== undefined && !(value <= cond.lte)) return false;
      return true;
    }
    return value === cond;
  };
  const rowMatch = (row, where = {}) => Object.entries(where).every(([k, v]) => fieldMatch(row[k], v));

  const prisma = {
    // The auth middleware reloads the account and its approved roles on every request: tokens minted by token()
    // below register their account here.
    user: {
      findUnique: async ({ where }) => {
        if (!grants.has(where.id)) return null;
        return { id: where.id, userRoles: grants.get(where.id).map((name) => ({ role: { name } })) };
      },
    },
    product: {
      findMany: async ({ where, select, include }) =>
        db.products
          .filter((p) => !where?.id?.in || where.id.in.includes(p.id))
          .map((p) =>
            include
              ? {
                  ...p,
                  category: db.categories.find((c) => c.id === p.categoryId) || { id: 1, name: 'Floor Tiles' },
                  listings: db.listings.filter((l) => l.productId === p.id),
                  visualizerAssets: approvedAssets(p.id),
                }
              : pick(p, select)
          ),
      // Visualizer-ready products: an approved texture is the part the tests vary.
      count: async () => db.products.filter((p) => p.widthMm && p.lengthMm && approvedAssets(p.id).length).length,
      findUnique: async ({ where, include }) => {
        const p = db.products.find((x) => x.id === where.id);
        if (!p) return null;
        if (!include) return { ...p };
        return { ...p, category: { id: 1, name: 'Floor Tiles' }, listings: [], visualizerAssets: approvedAssets(p.id) };
      },
      update: async ({ where, data }) => {
        const p = db.products.find((x) => x.id === where.id);
        Object.assign(p, data, { updatedAt: now() });
        return { ...p };
      },
    },
    partnerProduct: {
      findMany: async ({ where, select }) => db.listings.filter((l) => rowMatch(l, where)).map((l) => pick(l, select)),
      findUnique: async ({ where }) =>
        db.listings.find(
          (l) => l.partnerId === where.partnerId_productId.partnerId && l.productId === where.partnerId_productId.productId
        ) || null,
    },
    visualizerAsset: {
      create: async ({ data, include }) => {
        const { faces, ...rest } = data;
        const a = {
          id: ++db.seq.asset,
          sourceRef: null,
          finish: null,
          roughness: null,
          allowRotation: true,
          reviewedById: null,
          reviewNote: null,
          reviewedAt: null,
          ...rest,
          createdAt: now(),
          updatedAt: now(),
        };
        db.assets.push(a);
        for (const f of faces?.create || []) db.faces.push({ id: ++db.seq.face, assetId: a.id, ...f });
        return withAsset(a, include);
      },
      findUnique: async ({ where, include }) => withAsset(db.assets.find((a) => a.id === where.id), include),
      findMany: async ({ where, include }) =>
        db.assets.filter((a) => matchAsset(a, where)).map((a) => withAsset(a, include)),
      count: async ({ where }) => db.assets.filter((a) => matchAsset(a, where)).length,
      update: async ({ where, data, include }) => {
        const a = db.assets.find((x) => x.id === where.id);
        Object.assign(a, data, { updatedAt: now() });
        return withAsset(a, include);
      },
      delete: async ({ where }) => {
        db.assets = db.assets.filter((a) => a.id !== where.id);
        db.faces = db.faces.filter((f) => f.assetId !== where.id);
      },
    },
    visualizerFace: {
      deleteMany: async ({ where }) => {
        db.faces = db.faces.filter((f) => f.assetId !== where.assetId);
      },
      createMany: async ({ data }) => {
        for (const f of data) db.faces.push({ id: ++db.seq.face, ...f });
      },
    },
    visualizerEvent: {
      createMany: async ({ data }) => {
        for (const e of data) db.events.push({ id: ++db.seq.event, createdAt: now(), ...e });
        return { count: data.length };
      },
      groupBy: async ({ by, where }) => {
        const groups = new Map();
        for (const e of db.events.filter((x) => rowMatch(x, where))) {
          const key = JSON.stringify(by.map((k) => e[k]));
          if (!groups.has(key)) groups.set(key, { ...Object.fromEntries(by.map((k) => [k, e[k]])), _count: { _all: 0 } });
          groups.get(key)._count._all += 1;
        }
        return [...groups.values()];
      },
    },
    design: {
      create: async ({ data }) => {
        const d = {
          id: ++db.seq.design,
          style: null,
          photoKey: null,
          photoW: null,
          photoH: null,
          camera: null,
          room: null,
          thumbKey: null,
          shareToken: null,
          sharedAt: null,
          ...data,
          createdAt: now(),
          updatedAt: now(),
        };
        db.designs.push(d);
        return { ...d };
      },
      findUnique: async ({ where }) => {
        const d = db.designs.find((x) => (where.id !== undefined ? x.id === where.id : x.shareToken === where.shareToken));
        return d ? { ...d } : null;
      },
      findMany: async ({ where }) =>
        db.designs
          .filter((d) => designMatch(d, where))
          .sort((a, b) => b.updatedAt - a.updatedAt || b.id - a.id)
          .map((d) => ({ ...d })),
      count: async ({ where }) => db.designs.filter((d) => designMatch(d, where)).length,
      update: async ({ where, data }) => {
        const d = db.designs.find((x) => x.id === where.id);
        Object.assign(d, data, { updatedAt: now() });
        return { ...d };
      },
      delete: async ({ where }) => {
        db.designs = db.designs.filter((d) => d.id !== where.id);
      },
    },
    $transaction: async (fn) => fn(prisma),
  };
  return prisma;
}

function createFakeR2() {
  const objects = new Map();
  return {
    objects,
    deleted: [],
    configured: true,
    buckets: { public: 'textures', private: 'rooms' },
    isConfigured() {
      return this.configured;
    },
    isPrivateConfigured() {
      return this.configured;
    },
    publicUrl: (key) => `https://textures.test/${key}`,
    presignPut: async ({ key }) => `https://r2.test/upload/${key}?signature=x`,
    presignGet: async ({ key }) => `https://r2.test/get/${key}?signature=x`,
    headObject: async ({ key }) => objects.get(key) || null,
    async deleteObjects({ keys }) {
      this.deleted.push(...keys);
    },
  };
}

/** Loads the app with fresh fakes. Returns { app, db, r2 }. */
function loadApp() {
  const src = path.join(__dirname, '..', 'src');
  for (const id of Object.keys(require.cache)) {
    if (id.startsWith(src)) delete require.cache[id];
  }
  const db = createDb();
  const r2 = createFakeR2();
  const inject = (rel, exports) => {
    const id = require.resolve(path.join(src, rel));
    require.cache[id] = { id, filename: id, loaded: true, exports };
  };
  inject('config/prisma.js', createFakePrisma(db));
  inject('services/r2Service.js', r2);
  const app = require(path.join(src, 'app.js'));
  return { app, db, r2 };
}

/** Accounts that exist, with their approved roles (what the auth middleware reads back from the database). */
const grants = new Map();
const token = (id, roles) => {
  grants.set(Number(id), roles);
  return `Bearer ${jwt.sign({ sub: id, roles }, process.env.JWT_SECRET)}`;
};

module.exports = { loadApp, token };
