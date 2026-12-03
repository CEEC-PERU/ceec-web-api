'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const dns = require('node:dns');
const fs = require('node:fs');
const path = require('node:path');
const child = require('node:child_process');

test('local isolation denies non-loopback sockets, DNS, subprocesses and dotenv', () => {
  assert.throws(() => net.connect({ host: '192.0.2.1', port: 5432 }), { code: 'ERR_TEST_ISOLATION' });
  assert.throws(() => dns.lookup('example.invalid', () => {}), { code: 'ERR_TEST_ISOLATION' });
  assert.throws(() => new dns.Resolver().resolve4('example.invalid', () => {}), { code: 'ERR_TEST_ISOLATION' });
  assert.throws(() => child.spawn('not-executed'), { code: 'ERR_TEST_ISOLATION' });
  assert.throws(() => require('dotenv'), { code: 'ERR_TEST_ISOLATION' });
  assert.throws(() => fs.readFileSync(path.resolve(__dirname, '../.env')), { code: 'ERR_ACCESS_DENIED' });
  assert.equal(process.env.JWT_SECRET, undefined);
});

test('local isolation permits an explicitly bound loopback listener', async t => {
  const server = net.createServer(socket => socket.end('ok'));
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const received = await new Promise((resolve, reject) => {
    const socket = net.connect({ host: '127.0.0.1', port: server.address().port });
    socket.on('data', data => resolve(data.toString())); socket.on('error', reject);
  });
  assert.equal(received, 'ok');
});
