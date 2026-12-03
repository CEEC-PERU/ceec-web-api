'use strict';

// This module is deliberately not connected to HTTP routes. The future adapter
// must authenticate the caller, load current user/role/block status from a
// trusted source, identify the operation server-side, and resolve the resource
// owner independently of all request-supplied client IDs and payloads.
const ROLE_NAMES = ['student', 'admin', 'useradmin', 'superadmin'];
const PRIVILEGE_ASSIGNMENT = 'privileges.assign';
const validId = (value) => Number.isSafeInteger(value) && value > 0;
const deny = () => ({ allowed: false });

function createAuthorizer({ roles, permissions } = {}) {
  if (!roles || !permissions || typeof roles !== 'object' || typeof permissions !== 'object') {
    throw new TypeError('Roles and permissions must be configured explicitly');
  }
  const ids = new Map();
  for (const [name, id] of Object.entries(roles)) {
    if (!ROLE_NAMES.includes(name) || !validId(id) || ids.has(id)) {
      throw new TypeError('Invalid or duplicate role configuration');
    }
    ids.set(id, name);
  }
  if (ids.size === 0) throw new TypeError('At least one role must be configured');

  const grants = new Map();
  for (const [name, operations] of Object.entries(permissions)) {
    if (!ROLE_NAMES.includes(name) || !Object.hasOwn(roles, name) || !Array.isArray(operations) ||
        operations.some((value) => typeof value !== 'string' || !/^[a-z]+(?:\.[a-z]+)+$/.test(value))) {
      throw new TypeError('Invalid permission configuration');
    }
    grants.set(name, new Set(operations));
  }

  return function authorize(input) {
    if (!input || typeof input !== 'object') return deny();
    const { actor, operation, scope, resourceClientId } = input;
    if (!actor || !validId(actor.user_id) || !validId(actor.role_id) || actor.is_blocked !== false) return deny();
    const role = ids.get(actor.role_id);
    if (!role || typeof operation !== 'string' || !grants.get(role)?.has(operation)) return deny();
    if (operation === PRIVILEGE_ASSIGNMENT && role !== 'superadmin') return deny();
    if (!scope || typeof scope !== 'object') return deny();

    if (scope.type === 'global') {
      if (role !== 'superadmin' || resourceClientId !== undefined) return deny();
    } else if (scope.type === 'client') {
      if (!validId(scope.clientId) || !validId(resourceClientId) || scope.clientId !== resourceClientId) return deny();
      if (role !== 'superadmin' && (!validId(actor.client_id) || actor.client_id !== scope.clientId)) return deny();
    } else {
      return deny();
    }
    return { allowed: true };
  };
}

module.exports = { createAuthorizer };
