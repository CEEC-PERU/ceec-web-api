'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createBootstrap}=require('../src/authorization/superadmin-bootstrap');

test('serialized mock bootstrap creates at most one audited user and rolls back failures',async()=>{
  let users=[],audit=[],failure=false,tail=Promise.resolve();
  const runExclusive=fn=>{const next=tail.then(async()=>{const pendingUsers=[],pendingAudit=[];const tx={findRoles:async()=>[{name:'superadmin',role_id:37}],findSuperadmin:async()=>users[0],findByEmail:async email=>users.find(u=>u.email===email),createUser:async data=>{const u={...data,user_id:9};pendingUsers.push(u);return u;},appendAudit:async event=>{if(failure)throw Error('audit unavailable');pendingAudit.push(event);}};const result=await fn(tx);users.push(...pendingUsers);audit.push(...pendingAudit);return result;});tail=next.catch(()=>{});return next;};
  const bootstrap=createBootstrap({verifyOperator:async proof=>proof==='operator'?{id:'synthetic-operator'}:null,runExclusive,hashPassword:async()=>'<synthetic-hash>'});
  await assert.rejects(bootstrap({proof:'bad',email:'a@example.test',password:'not-real-password'}));assert.equal(users.length,0);
  failure=true;await assert.rejects(bootstrap({proof:'operator',email:'a@example.test',password:'not-real-password'}));assert.equal(users.length,0);assert.equal(audit.length,0);
  failure=false;const results=await Promise.allSettled([bootstrap({proof:'operator',email:'a@example.test',password:'not-real-password'}),bootstrap({proof:'operator',email:'b@example.test',password:'not-real-password'})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(users.length,1);assert.equal(audit.length,1);assert.equal(audit[0].operator_id,'synthetic-operator');
  assert.equal(JSON.stringify(audit).includes('not-real-password'),false);
});
