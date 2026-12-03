'use strict';

// Defense in depth for explicitly selected Node tests; not an OS firewall.
// The launcher also uses Node permissions and a restricted environment.
const net = require('node:net');
const dns = require('node:dns');
const dgram = require('node:dgram');
const childProcess = require('node:child_process');
const Module = require('node:module');

const allowedEnvironment = new Set(['SYSTEMROOT','WINDIR','TEMP','TMP','PATH','COMSPEC','PATHEXT','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE']);
for (const key of Object.keys(process.env)) if (!allowedEnvironment.has(key.toUpperCase())) delete process.env[key];

const deny = () => { const error = new Error('Operation blocked by local test isolation'); error.code = 'ERR_TEST_ISOLATION'; throw error; };
const loopback = host => host === '127.0.0.1' || host === '::1';
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = args[0];
  const options = Array.isArray(first) ? first[0] : first;
  const host = typeof options === 'object' && options !== null ? (options.host || options.hostname) : args[1];
  if (typeof options === 'object' && options !== null && options.path) return deny();
  if (!loopback(host)) return deny();
  return originalConnect.apply(this, args);
};
const originalListen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  const first = args[0];
  const host = typeof first === 'object' && first !== null ? first.host : args[1];
  if (!loopback(host)) return deny();
  return originalListen.apply(this, args);
};
const originalLookup = dns.lookup;
dns.lookup = function (host, ...args) { if (!loopback(host)) return deny(); return originalLookup.call(this, host, ...args); };
for (const key of Object.keys(dns)) if (key.startsWith('resolve') || key === 'reverse' || key === 'lookupService') dns[key] = deny;
if (dns.Resolver) for (const key of Object.getOwnPropertyNames(dns.Resolver.prototype)) if (key.startsWith('resolve') || key === 'reverse') dns.Resolver.prototype[key] = deny;
if (dns.promises) {
  for (const key of Object.keys(dns.promises)) if (key === 'lookup' || key === 'lookupService' || key.startsWith('resolve') || key === 'reverse') dns.promises[key] = deny;
  if (dns.promises.Resolver) for (const key of Object.getOwnPropertyNames(dns.promises.Resolver.prototype)) if (key.startsWith('resolve') || key === 'reverse') dns.promises.Resolver.prototype[key] = deny;
}
dgram.createSocket = deny;
for (const key of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']) childProcess[key] = deny;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'dotenv' || request === 'node:worker_threads' || request === 'worker_threads') return deny();
  return originalLoad.call(this, request, parent, isMain);
};
