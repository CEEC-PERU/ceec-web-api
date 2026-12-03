'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {shouldSyncSchema}=require('../src/config/schema-sync-config');
test('schema sync retains its historical default and can be explicitly disabled',()=>{
 assert.equal(shouldSyncSchema(undefined),true);assert.equal(shouldSyncSchema('true'),true);assert.equal(shouldSyncSchema('false'),false);
 for(const value of ['', '0','TRUE','yes'])assert.throws(()=>shouldSyncSchema(value));
});
