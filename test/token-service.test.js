'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { createTokenService, getConfiguredTokenService } = require('../src/authorization/token-service');
const { createAuthorizer } = require('../src/authorization/authorize');
const { createAuthorizationMiddleware } = require('../src/authorization/middleware');

test('JWT configuration must be explicit and strong enough', () => {
  for (const secret of [undefined, '', 'short', Buffer.alloc(0), Buffer.alloc(31)]) {
    assert.throws(() => createTokenService({ secret }), TypeError);
  }
});

test('runtime configuration fails closed without touching environment files', () => {
  const previous = process.env.JWT_SECRET;
  try {
    delete process.env.JWT_SECRET;
    assert.throws(() => getConfiguredTokenService(), TypeError);
    process.env.JWT_SECRET = 'short';
    assert.throws(() => getConfiguredTokenService(), TypeError);
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    const service = getConfiguredTokenService();
    assert.equal(service.verify(service.sign({ id: 7 })).id, 7);
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});

test('same configured service signs and verifies only valid time-limited identity', () => {
  const secret = randomBytes(32);
  const service = createTokenService({ secret });
  for (const role of [1, 2, 3, 37]) {
    const claims = service.verify(service.sign({ id: 7, role, client_id: 10 }));
    assert.equal(claims.id, 7); assert.equal(claims.role, role);
    assert.equal(claims.exp - claims.iat, 86400);
  }
  for (const id of [undefined, 0, -1, '7', 1.5]) assert.throws(() => service.sign({ id }), TypeError);
  assert.throws(() => service.verify(jwt.sign({ id: 0 }, secret, { expiresIn: '1h' })));
  assert.throws(() => service.verify(jwt.sign({ id: 7 }, secret)));
});

test('rejects wrong, expired, manipulated, malformed and unsupported tokens and old key', () => {
  const secret = randomBytes(32), old = randomBytes(32);
  const service = createTokenService({ secret });
  const valid = service.sign({ id: 7 });
  const [header, , signature] = valid.split('.');
  const forged = `${header}.${Buffer.from('{"id":8}').toString('base64url')}.${signature}`;
  const bad = [jwt.sign({ id: 7 }, old, { expiresIn: '1h' }),
    jwt.sign({ id: 7 }, secret, { expiresIn: -1 }), forged, 'bad.token',
    jwt.sign({ id: 7 }, secret, { algorithm: 'HS384', expiresIn: '1h' })];
  for (const value of bad) assert.throws(() => service.verify(value));
  const previous = createTokenService({ secret: old }).sign({ id: 7 });
  assert.throws(() => service.verify(previous));
});

test('authorization uses current synthetic account, not role in a valid token', async () => {
  const service = createTokenService({ secret: randomBytes(32) });
  const token = service.sign({ id: 7, role: 37 });
  const authorize = createAuthorizer({ roles: { admin: 2, superadmin: 37 },
    permissions: { admin: ['clients.read'], superadmin: ['clients.read'] } });
  let actor = { user_id: 7, role_id: 37, client_id: null, is_blocked: false };
  const guard = createAuthorizationMiddleware({ operation: 'clients.read', authorize,
    verifyToken: service.verify, loadUser: async () => actor,
    resolveResource: async () => ({ scope: { type: 'global' } }) });
  const request = async () => {
    const res = { code: 200, status(n) { this.code = n; return this; }, json() { return this; } };
    let calls = 0; await guard({ headers: { authorization: `Bearer ${token}` } }, res, () => calls++);
    return { code: res.code, calls };
  };
  assert.deepEqual(await request(), { code: 200, calls: 1 });
  actor = { ...actor, role_id: 2, client_id: 10 };
  assert.deepEqual(await request(), { code: 403, calls: 0 });
  actor = { ...actor, role_id: 37, is_blocked: true };
  assert.deepEqual(await request(), { code: 403, calls: 0 });
});
