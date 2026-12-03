'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const migration=require('../migrations/20261203-prepare-superadmin-role');

test('role migration inserts no fixed ID and refuses ambiguous catalog',async()=>{
  let existing=[],insertions=[],locks=0;
  const transaction={synthetic:true};
  const sequelize={getDialect:()=> 'postgres',transaction:async(_options,work)=>work(transaction),query:async(sql,options)=>{assert.equal(options.transaction,transaction);if(sql.includes('pg_advisory_xact_lock')){locks++;return [[],{}];}return [existing,{}];}};
  const qi={sequelize,bulkInsert:async(table,rows,options)=>{assert.equal(table,'roles');assert.equal(options.transaction,transaction);insertions.push(...rows);}};
  await migration.up(qi);assert.equal(insertions.length,1);assert.equal(insertions[0].name,'superadmin');assert.equal(Object.hasOwn(insertions[0],'role_id'),false);
  existing=[{role_id:37,name:'superadmin'}];await migration.up(qi);assert.equal(insertions.length,1);
  existing=[{role_id:37,name:'SUPERADMIN'}];await assert.rejects(migration.up(qi));assert.equal(insertions.length,1);
  existing=[{role_id:37,name:'superadmin'},{role_id:38,name:'superadmin'}];await assert.rejects(migration.up(qi));assert.equal(insertions.length,1);
  assert.equal(locks,4);await assert.rejects(migration.down(qi),/preserved/i);
});
