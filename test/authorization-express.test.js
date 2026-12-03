'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAuthorizer } = require('../src/authorization/authorize');
const { createAuthorizationMiddleware } = require('../src/authorization/middleware');

let express;
try { express = require('express'); } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND' || !error.message.includes("'express'")) throw error;
}

test('isolated Express route runs middleware without the application server', { skip: !express && 'Express dependency is not installed locally' }, async (t) => {
  const app = express();
  app.use(express.json());
  const actor = { user_id: 7, role_id: 2, client_id: 10, is_blocked: false };
  const authorize = createAuthorizer({ roles: { admin: 2, superadmin: 37 },
    permissions: { admin: ['clients.read'], superadmin: ['clients.read'] } });
  app.get('/test/clients/:id', createAuthorizationMiddleware({ operation: 'clients.read', authorize,
    verifyToken: async (token) => { if (token !== 'valid') throw Error('invalid or expired'); return { id: 7 }; },
    loadUser: async () => actor,
    resolveResource: async ({ req }) => ({ scope: { type: 'client', clientId: Number(req.params.id) }, resourceClientId: 10 }),
  }), (req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}/test/clients`;
  assert.equal((await fetch(`${base}/10`, { headers: { authorization: 'Bearer valid' } })).status, 200);
  assert.equal((await fetch(`${base}/20`, { headers: { authorization: 'Bearer valid' } })).status, 403);
  assert.equal((await fetch(`${base}/10`, { headers: { authorization: 'Bearer invalid' } })).status, 401);
});
