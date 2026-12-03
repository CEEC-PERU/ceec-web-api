'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { randomBytes } = require('node:crypto');
const { Server } = require('socket.io');
const WebSocket = require('ws');
const { createTokenService } = require('../src/authorization/token-service');
const { attachSocketHandlers } = require('../src/services/socketService');

test('Socket.IO transport authenticates a synthetic token and records one session', async (t) => {
  const tokens = createTokenService({ secret: randomBytes(32) });
  const sessions = [];
  const server = createServer(); const io = new Server(server);
  attachSocketHandlers(io, { tokenService: tokens,
    loadUser: async () => ({ user_id: 11, role_id: 1, is_blocked: false }),
    createSession: async (value) => sessions.push(value) });
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const client = new WebSocket(`ws://127.0.0.1:${server.address().port}/socket.io/?EIO=4&transport=websocket`);
  t.after(() => { client.terminate(); return new Promise((resolve) => io.close(resolve)); });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Socket.IO handshake timed out')), 3000);
    client.on('error', reject);
    client.on('message', (data) => {
      const message = data.toString();
      if (message.startsWith('0')) client.send('40');
      else if (message.startsWith('40')) client.send('42' + JSON.stringify(['login', { userToken: tokens.sign({ id: 11, role: 1 }) }]));
      else if (message.startsWith('42')) {
        const [event, users] = JSON.parse(message.slice(2));
        if (event === 'active-users' && users.includes(11)) { clearTimeout(timeout); client.send('42["logout"]'); resolve(); }
      }
    });
  });
  await new Promise((resolve, reject) => {
    const until = Date.now() + 2000;
    const check = () => sessions.length ? resolve() : Date.now() > until ? reject(new Error('Session not recorded')) : setTimeout(check, 10);
    check();
  });
  assert.equal(sessions.length, 1); assert.equal(sessions[0].user_id, 11);
});
