'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createAuthorizer } = require('../src/authorization/authorize');
const { createAuthorizationMiddleware } = require('../src/authorization/middleware');

test('real JWT verification and authorization on isolated Express routes', async (t) => {
  const secret = randomBytes(32);
  const otherSecret = randomBytes(32);
  const users = new Map();
  const owners = new Map([[10, 10], [20, 20], [99, 99]]);
  const initialUser = { user_id: 7, role_id: 2, client_id: 10, is_blocked: false };
  const authorize = createAuthorizer({ roles: { student: 1, admin: 2, useradmin: 3, superadmin: 37 },
    permissions: { student: [], admin: ['clients.read'], useradmin: ['clients.read'], superadmin: ['clients.read'] } });
  const common = {
    operation: 'clients.read', authorize,
    verifyToken: (token) => jwt.verify(token, secret, { algorithms: ['HS256'] }),
    loadUser: (id) => users.get(id),
  };
  const app = express();
  app.get('/clients/:id', createAuthorizationMiddleware({ ...common, resolveResource: ({ req }) => ({
    scope: { type: 'client', clientId: Number(req.params.id) }, resourceClientId: owners.get(Number(req.params.id)),
  }) }), (req, res) => res.json({ ok: true }));
  app.get('/global', createAuthorizationMiddleware({ ...common,
    resolveResource: () => ({ scope: { type: 'global' } }),
  }), (req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const token = (claims = { id: 7 }, key = secret, options = {}) => jwt.sign(claims, key, { algorithm: 'HS256', expiresIn: '5m', ...options });
  const request = async (path, value) => (await fetch(`${origin}${path}`, { headers: { authorization: `Bearer ${value}` } })).status;
  const valid = token();
  const payload = Buffer.from(JSON.stringify({ id: 8, role_id: 37 })).toString('base64url');
  const parts = valid.split('.');
  const cases = [
    ['valid signed token, own client', () => request('/clients/10', valid), 200],
    ['incorrect signature', () => request('/clients/10', token({ id: 7 }, otherSecret)), 401],
    ['expired token', () => request('/clients/10', token({ id: 7 }, secret, { expiresIn: -1 })), 401],
    ['tampered payload', () => request('/clients/10', `${parts[0]}.${payload}.${parts[2]}`), 401],
    ['malformed token', () => request('/clients/10', 'invalid.jwt'), 401],
    ['disallowed algorithm', () => request('/clients/10', token({ id: 7 }, secret, { algorithm: 'HS384' })), 401],
    ['nonexistent user', () => request('/clients/10', token({ id: 999 })), 403],
    ['blocked user', () => { users.set(7, { ...initialUser, is_blocked: true }); return request('/clients/10', valid); }, 403],
    ['role revoked after token was issued', () => { users.set(7, { ...initialUser, role_id: 37 }); const issued = token({ id: 7, role: 37 }); users.set(7, { ...initialUser, role_id: 1 }); return request('/global', issued); }, 403],
    ['JWT role differs from current role', () => request('/global', token({ id: 7, role: 37 })), 403],
    ['administrator outside own client', () => request('/clients/20', valid), 403],
    ['superadmin global access', () => { users.set(7, { ...initialUser, role_id: 37, client_id: null }); return request('/global', valid); }, 200],
    ['superadmin accesses a newly added client', () => { users.set(7, { ...initialUser, role_id: 37, client_id: null }); return request('/clients/99', valid); }, 200],
  ];
  for (const [name, run, expected] of cases) {
    await t.test(name, async () => { users.set(7, { ...initialUser }); assert.equal(await run(), expected); });
  }
});
