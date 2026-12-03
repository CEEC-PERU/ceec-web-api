const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAuthorizer } = require('../src/authorization/authorize');

const roles = { student: 1, admin: 2, useradmin: 3, superadmin: 17 };
const permissions = {
  student: ['courses.read'],
  admin: ['courses.read', 'users.update'],
  useradmin: ['courses.read'],
  superadmin: ['courses.read', 'users.update', 'privileges.assign'],
};
const authorize = createAuthorizer({ roles, permissions });
const actor = (role_id, client_id = 10, is_blocked = false) => ({
  user_id: 42, role_id, client_id, is_blocked,
});
const request = (overrides = {}) => ({
  actor: actor(roles.admin), operation: 'courses.read',
  scope: { type: 'client', clientId: 10 }, resourceClientId: 10,
  ...overrides,
});
const allowed = (input) => authorize(input).allowed;

test('denies missing authentication, unknown roles and blocked or unknown status', () => {
  assert.equal(allowed(request({ actor: null })), false);
  assert.equal(allowed(request({ actor: actor(99) })), false);
  assert.equal(allowed(request({ actor: actor(roles.admin, 10, true) })), false);
  assert.equal(allowed(request({ actor: actor(roles.admin, 10, null) })), false);
});

test('applies explicitly configured operations for each existing role', () => {
  for (const role of [roles.student, roles.admin, roles.useradmin]) {
    assert.equal(allowed(request({ actor: actor(role) })), true);
    assert.equal(allowed(request({ actor: actor(role), operation: 'unknown' })), false);
  }
  assert.equal(allowed(request({ actor: actor(roles.student), operation: 'users.update' })), false);
  assert.equal(allowed(request({ actor: actor(roles.useradmin), operation: 'users.update' })), false);
});

test('allows only an explicitly configured superadmin to use global scope', () => {
  const scope = { type: 'global' };
  assert.equal(allowed(request({ actor: actor(roles.superadmin, null), scope, resourceClientId: undefined })), true);
  for (const role of [roles.student, roles.admin, roles.useradmin]) {
    assert.equal(allowed(request({ actor: actor(role, null), scope, resourceClientId: undefined })), false);
  }
  assert.equal(allowed(request({ actor: actor(4, null), scope, resourceClientId: undefined })), false);
});

test('rejects manipulated client scope and mismatched resource ownership', () => {
  assert.equal(allowed(request({ scope: { type: 'client', clientId: 20 }, resourceClientId: 20 })), false);
  assert.equal(allowed(request({ resourceClientId: 20 })), false);
  assert.equal(allowed(request({ actor: actor(roles.superadmin), resourceClientId: 20 })), false);
  assert.equal(allowed(request({ scope: { type: 'client', clientId: '10' } })), false);
  assert.equal(allowed(request({ scope: { type: 'client', clientId: 10 }, resourceClientId: null })), false);
  assert.equal(allowed(request({ scope: { type: 'global' }, resourceClientId: 10 })), false);
});

test('privilege assignment requires explicit capability and global role', () => {
  for (const role of [roles.student, roles.admin, roles.useradmin]) {
    assert.equal(allowed(request({ actor: actor(role), operation: 'privileges.assign' })), false);
  }
  assert.equal(allowed(request({ actor: actor(roles.superadmin), operation: 'privileges.assign' })), true);
  const overlyPermissive = createAuthorizer({ roles, permissions: { admin: ['privileges.assign'] } });
  assert.equal(overlyPermissive(request({ operation: 'privileges.assign' })).allowed, false);
});

test('fails closed on missing, duplicate, mutable or malformed policy and inputs', () => {
  assert.throws(() => createAuthorizer({ roles: { ...roles, superadmin: 2 }, permissions }), TypeError);
  assert.throws(() => createAuthorizer({ roles, permissions: { unknown: ['courses.read'] } }), TypeError);
  assert.throws(() => createAuthorizer({ roles, permissions: { admin: 'courses.read' } }), TypeError);
  assert.equal(authorize(null).allowed, false);
  assert.equal(allowed(request({ actor: { ...actor(roles.admin), user_id: 0 } })), false);
  assert.equal(allowed(request({ actor: { ...actor(roles.admin), role_id: '2' } })), false);
  assert.equal(allowed(request({ scope: null })), false);
  const mutable = { admin: ['courses.read'] };
  const frozenPolicy = createAuthorizer({ roles, permissions: mutable });
  mutable.admin.push('users.update');
  assert.equal(frozenPolicy(request({ operation: 'users.update' })).allowed, false);
});
