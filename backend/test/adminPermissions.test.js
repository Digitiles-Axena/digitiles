const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  PERMISSIONS, GRANTABLE_PERMISSIONS, effectivePermissions, hasPermission, validateGrants,
} = require('../src/services/permissions');
const { demoLoginBlocked, validateNewPassword } = require('../src/services/passwordPolicy');

const main = { roles: ['MAIN_ADMIN'], permissions: effectivePermissions(['MAIN_ADMIN'], []) };
const legacy = { roles: ['ADMIN'], permissions: effectivePermissions(['ADMIN'], []) };
const subNone = { roles: ['SUB_ADMIN'], permissions: effectivePermissions(['SUB_ADMIN'], []) };
const subReviewer = {
  roles: ['SUB_ADMIN'],
  permissions: effectivePermissions(['SUB_ADMIN'], [PERMISSIONS.ROLE_APPLICATIONS_REVIEW]),
};
const customer = { roles: ['CUSTOMER'], permissions: [] };

test('main admin (and legacy ADMIN) has every permission', () => {
  for (const p of Object.values(PERMISSIONS)) {
    assert.equal(hasPermission(main, p), true, p);
    assert.equal(hasPermission(legacy, p), true, p);
  }
});

test('sub-admin has nothing by default, only what main admin granted', () => {
  for (const p of Object.values(PERMISSIONS)) assert.equal(hasPermission(subNone, p), false, p);
  assert.equal(hasPermission(subReviewer, PERMISSIONS.ROLE_APPLICATIONS_REVIEW), true);
  assert.equal(hasPermission(subReviewer, PERMISSIONS.OVERVIEW_VIEW), false);
  assert.equal(hasPermission(subReviewer, PERMISSIONS.CATALOG_MANAGE), false);
});

test('sub-admin management and audit are never grantable', () => {
  assert.equal(GRANTABLE_PERMISSIONS.includes(PERMISSIONS.SUB_ADMINS_MANAGE), false);
  assert.equal(GRANTABLE_PERMISSIONS.includes(PERMISSIONS.AUDIT_VIEW), false);
  assert.ok(validateGrants([PERMISSIONS.SUB_ADMINS_MANAGE]).error);
  assert.ok(validateGrants(['nonsense']).error);
  assert.deepEqual(validateGrants([PERMISSIONS.ANALYTICS_VIEW, PERMISSIONS.ANALYTICS_VIEW]).permissions,
    [PERMISSIONS.ANALYTICS_VIEW]);
  // Even a forged grant row cannot give a sub-admin main-only powers.
  const forged = { roles: ['SUB_ADMIN'], permissions: [PERMISSIONS.SUB_ADMINS_MANAGE] };
  assert.equal(hasPermission(forged, PERMISSIONS.SUB_ADMINS_MANAGE), false);
});

test('non-admins have no admin permissions', () => {
  for (const p of Object.values(PERMISSIONS)) assert.equal(hasPermission(customer, p), false, p);
  assert.equal(hasPermission(null, PERMISSIONS.OVERVIEW_VIEW), false);
});

test('demo passwords are blocked in production and rejected as new passwords', () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  assert.equal(demoLoginBlocked('demo1234'), true);
  assert.equal(demoLoginBlocked('a-unique-real-password'), false);
  process.env.NODE_ENV = prev;
  assert.ok(validateNewPassword('demo1234', { admin: true }));
  assert.ok(validateNewPassword('short', { admin: true }));
  assert.equal(validateNewPassword('a-long-unique-passphrase', { admin: true }), null);
});
