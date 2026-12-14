// Admin permission model.
//
// MAIN_ADMIN is the single platform owner (Lekhon): every permission, full
// ecosystem overview/control, and the only account that may create
// sub-admins or grant/revoke their permissions. The legacy ADMIN role is
// treated as main admin so the existing admin account keeps working until
// the team reassigns it to MAIN_ADMIN and removes ADMIN from anyone else
// (see backend/docs/ADMIN_SYSTEM.md). SUB_ADMIN has NO permission by
// default: each capability must be granted explicitly by the main admin
// (AdminPermission rows) and is enforced here on the backend for every
// admin route — hiding a button in the frontend is never the control.

const PERMISSIONS = Object.freeze({
  OVERVIEW_VIEW: 'overview.view',
  ANALYTICS_VIEW: 'analytics.view',
  USERS_VIEW: 'users.view',
  ORDERS_VIEW: 'orders.view',
  LISTINGS_VIEW: 'listings.view',
  ROLE_APPLICATIONS_REVIEW: 'role_applications.review',
  CATALOG_MANAGE: 'catalog.manage',
  VISUALIZER_REVIEW: 'visualizer.review',
  VISUALIZER_STATS: 'visualizer.stats',
  // Main-admin only, never grantable to a sub-admin:
  SUB_ADMINS_MANAGE: 'sub_admins.manage',
  AUDIT_VIEW: 'audit.view',
});

const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));
const MAIN_ONLY_PERMISSIONS = Object.freeze([PERMISSIONS.SUB_ADMINS_MANAGE, PERMISSIONS.AUDIT_VIEW]);
const GRANTABLE_PERMISSIONS = Object.freeze(ALL_PERMISSIONS.filter((p) => !MAIN_ONLY_PERMISSIONS.includes(p)));

const isMainAdminRoles = (roles = []) => roles.includes('MAIN_ADMIN') || roles.includes('ADMIN');
const isSubAdminRoles = (roles = []) => roles.includes('SUB_ADMIN');
const isAdminRoles = (roles = []) => isMainAdminRoles(roles) || isSubAdminRoles(roles);

/** Effective permissions: main admin = all; sub-admin = granted subset only. */
function effectivePermissions(roles = [], granted = []) {
  if (isMainAdminRoles(roles)) return [...ALL_PERMISSIONS];
  if (!isSubAdminRoles(roles)) return [];
  return granted.filter((p) => GRANTABLE_PERMISSIONS.includes(p));
}

function hasPermission(user, permission) {
  if (!user) return false;
  if (isMainAdminRoles(user.roles)) return true;
  if (MAIN_ONLY_PERMISSIONS.includes(permission)) return false;
  return isSubAdminRoles(user.roles) && (user.permissions || []).includes(permission);
}

/** Validate a grant list from the main admin. Returns {permissions} or {error}. */
function validateGrants(input) {
  if (input === undefined) return { permissions: [] };
  if (!Array.isArray(input) || input.some((p) => typeof p !== 'string')) {
    return { error: 'permissions must be an array of permission strings' };
  }
  const unique = [...new Set(input)];
  const bad = unique.filter((p) => !GRANTABLE_PERMISSIONS.includes(p));
  if (bad.length) {
    return { error: `Not grantable: ${bad.join(', ')}. Grantable: ${GRANTABLE_PERMISSIONS.join(', ')}` };
  }
  return { permissions: unique };
}

module.exports = {
  PERMISSIONS, ALL_PERMISSIONS, MAIN_ONLY_PERMISSIONS, GRANTABLE_PERMISSIONS,
  isMainAdminRoles, isSubAdminRoles, isAdminRoles, effectivePermissions, hasPermission, validateGrants,
};
