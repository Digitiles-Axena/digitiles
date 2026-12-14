const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { loadApp, token } = require('./helpers');

test('a role in the token is not trusted: the database decides', async () => {
  const { app } = loadApp();
  // The account really is a customer; its token claims ADMIN (e.g. a role revoked after sign-in).
  const forged = `Bearer ${jwt.sign({ sub: 9001, roles: ['ADMIN'] }, process.env.JWT_SECRET)}`;
  token(9001, ['CUSTOMER']);
  const res = await request(app).get('/api/admin/role-applications').set('Authorization', forged);
  assert.equal(res.status, 403);
});

test('a token for an account that no longer exists is refused', async () => {
  const { app } = loadApp();
  const orphan = `Bearer ${jwt.sign({ sub: 424242, roles: ['ADMIN'] }, process.env.JWT_SECRET)}`;
  const res = await request(app).get('/api/admin/role-applications').set('Authorization', orphan);
  assert.equal(res.status, 401);
});

test('unsigned and wrongly signed tokens are refused', async () => {
  const { app } = loadApp();
  token(7, ['ADMIN']);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 7, roles: ['ADMIN'] })}.`;
  const otherKey = jwt.sign({ sub: 7, roles: ['ADMIN'] }, 'some-other-secret');
  for (const t of [none, otherKey]) {
    const res = await request(app).get('/api/admin/role-applications').set('Authorization', `Bearer ${t}`);
    assert.equal(res.status, 401);
  }
});

test('CORS only answers the configured frontend origin', async () => {
  const { app } = loadApp();
  const good = await request(app).get('/api/health').set('Origin', 'http://localhost:3000');
  assert.equal(good.headers['access-control-allow-origin'], 'http://localhost:3000');
  const evil = await request(app).get('/api/health').set('Origin', 'https://evil.example');
  assert.equal(evil.headers['access-control-allow-origin'], undefined);
});

test('security headers are set and the framework is not advertised', async () => {
  const { app } = loadApp();
  const res = await request(app).get('/api/health');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'DENY');
});

test('login is rate limited per account', async () => {
  const { app } = loadApp();
  const body = { email: 'victim@example.com', password: 'wrong-password' };
  for (let i = 0; i < 10; i++) {
    const res = await request(app).post('/api/auth/login').send(body);
    assert.equal(res.status, 401);
  }
  const blocked = await request(app).post('/api/auth/login').send(body);
  assert.equal(blocked.status, 429);
});

test('login rejects non-string credentials without crashing', async () => {
  const { app } = loadApp();
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: { $ne: null }, password: ['x'] });
  assert.equal(res.status, 400);
});

test('auth responses are not cacheable', async () => {
  const { app } = loadApp();
  const res = await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'wrong-password' });
  assert.equal(res.headers['cache-control'], 'no-store');
});
