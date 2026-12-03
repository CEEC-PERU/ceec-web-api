'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {databaseTlsOptions}=require('../src/config/database-tls');
test('database TLS verifies certificates by default and uses only an explicitly configured CA',()=>{
 assert.equal(databaseTlsOptions({}).rejectUnauthorized,true);
 assert.equal(databaseTlsOptions({DB_SSL_CA:'synthetic-ca'}).ca,'synthetic-ca');
 assert.throws(()=>databaseTlsOptions({DB_SSL_CA:'   '}));
 assert.equal(databaseTlsOptions({NODE_TLS_REJECT_UNAUTHORIZED:'0'}).rejectUnauthorized,true);
});
