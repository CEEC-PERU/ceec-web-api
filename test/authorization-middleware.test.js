'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAuthorizer } = require('../src/authorization/authorize');
const { createAuthorizationMiddleware } = require('../src/authorization/middleware');

const roles = { student: 1, admin: 2, useradmin: 3, superadmin: 37 };
const authorize = createAuthorizer({ roles, permissions: {
  student: [], admin: ['clients.read'], useradmin: ['clients.read'], superadmin: ['clients.read'],
} });
const baseUser = { user_id: 7, role_id: roles.admin, client_id: 10, is_blocked: false };

async function exercise({ token = 'valid', claims = { id: 7 }, user = baseUser,
  owner = 10, resourceError, identityError, verifyError, body = {}, requestedClient = 10,
  decision = authorize, scopeType = 'client' } = {}) {
  const req = { headers: token === null ? {} : { authorization: `Bearer ${token}` }, body, params: { clientId: requestedClient } };
  const res = { statusCode: 200, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  let nextCalls = 0;
  const middleware = createAuthorizationMiddleware({ operation: 'clients.read', authorize: decision,
    verifyToken: async () => { if (verifyError) throw Error('bad token'); return claims; },
    loadUser: async () => { if (identityError) throw Error('identity unavailable'); return user; },
    resolveResource: async () => { if (resourceError) throw Error('resource unavailable'); return scopeType === 'global'
      ? { scope: { type: 'global' } }
      : { scope: { type: 'client', clientId: requestedClient }, resourceClientId: owner }; },
  });
  await middleware(req, res, () => { nextCalls++; });
  return { status: res.statusCode, nextCalls };
}

test('missing authentication and invalid or expired tokens do not continue', async () => {
  for (const args of [{ token: null }, { token: 'invalid', verifyError: true }, { token: 'expired', verifyError: true }, { claims: { id: '7' } }]) {
    assert.deepEqual(await exercise(args), { status: 401, nextCalls: 0 });
  }
});
test('nonexistent, mismatched, blocked, unknown and insufficient users are denied', async () => {
  for (const user of [null, { ...baseUser, user_id: 8 }, { ...baseUser, is_blocked: true },
    { ...baseUser, role_id: 999 }, { ...baseUser, role_id: roles.student }]) {
    assert.deepEqual(await exercise({ user }), { status: 403, nextCalls: 0 });
  }
});
test('administrator and useradmin access only their own client', async () => {
  for (const role_id of [roles.admin, roles.useradmin]) {
    const user = { ...baseUser, role_id };
    assert.equal((await exercise({ user })).nextCalls, 1);
    assert.deepEqual(await exercise({ user, requestedClient: 20, owner: 20 }), { status: 403, nextCalls: 0 });
  }
});
test('configured superadmin can access different and newly created clients and global scope', async () => {
  const user = { ...baseUser, role_id: roles.superadmin, client_id: null };
  for (const id of [10, 20, 123456]) assert.equal((await exercise({ user, requestedClient: id, owner: id })).nextCalls, 1);
  assert.equal((await exercise({ user, scopeType: 'global' })).nextCalls, 1);
});
test('claims and body cannot promote role or substitute client ownership', async () => {
  assert.deepEqual(await exercise({ claims: { id: 7, role_id: roles.superadmin, client_id: 20 },
    body: { role_id: roles.superadmin, client_id: 20 }, requestedClient: 20, owner: 20 }), { status: 403, nextCalls: 0 });
  assert.deepEqual(await exercise({ body: { client_id: 10 }, requestedClient: 10, owner: 20 }), { status: 403, nextCalls: 0 });
});
test('reloading current user revokes global access immediately on next request', async () => {
  const scopeType = 'global';
  assert.equal((await exercise({ user: { ...baseUser, role_id: roles.superadmin }, scopeType })).nextCalls, 1);
  assert.deepEqual(await exercise({ user: baseUser, scopeType }), { status: 403, nextCalls: 0 });
});
test('identity and ownership source failures fail closed without leaking errors', async () => {
  for (const args of [{ identityError: true }, { resourceError: true }]) {
    assert.deepEqual(await exercise(args), { status: 503, nextCalls: 0 });
  }
  assert.deepEqual(await exercise({ decision: () => ({ allowed: 'true' }) }), { status: 403, nextCalls: 0 });
  assert.deepEqual(await exercise({ decision: () => { throw Error('policy failure'); } }), { status: 503, nextCalls: 0 });
});

test('requires explicit dependencies and does not call sources before verification', async () => {
  assert.throws(() => createAuthorizationMiddleware({}), TypeError);
  let calls = 0;
  const guard = createAuthorizationMiddleware({ operation: 'clients.read', authorize,
    verifyToken: async () => { throw Error('invalid'); },
    loadUser: async () => { calls++; return baseUser; },
    resolveResource: async () => { calls++; return {}; },
  });
  const res = { statusCode: 0, status(code) { this.statusCode = code; return this; }, json() { return this; } };
  await guard({ headers: { authorization: 'Bearer invalid' } }, res, () => { calls++; });
  assert.equal(res.statusCode, 401);
  assert.equal(calls, 0);
});
