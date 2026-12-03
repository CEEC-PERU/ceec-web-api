'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const bcrypt=require('bcrypt');
const { createBootstrap }=require('../src/authorization/superadmin-bootstrap');

test('bootstrap rejects untrusted operators, audits first creation and refuses duplicates',async()=>{
  let users=[],audit=[];
  const bootstrap=createBootstrap({verifyOperator:async proof=>proof==='authorized-synthetic-operator'?{id:'operator-test'}:null,runExclusive:async fn=>fn({
    findRoles:async()=>[{name:'superadmin',role_id:37}],findSuperadmin:async()=>users.find(u=>u.role_id===37),findByEmail:async email=>users.find(u=>u.email===email),
    createUser:async user=>{const row={...user,user_id:71};users.push(row);return row;},appendAudit:async event=>audit.push(event),
  })});
  const credentials={email:'synthetic@example.test',password:'synthetic-password'};
  await assert.rejects(bootstrap({proof:'wrong',...credentials}));assert.equal(users.length,0);
  const result=await bootstrap({proof:'authorized-synthetic-operator',...credentials});
  assert.deepEqual(result,{user_id:71});assert.equal(users[0].role_id,37);assert.equal(await bcrypt.compare(credentials.password,users[0].password),true);
  assert.equal(audit.length,1);assert.equal(audit[0].operator_id,'operator-test');assert.equal(JSON.stringify(audit).includes(credentials.password),false);assert.equal(JSON.stringify(audit).includes(users[0].password),false);
  await assert.rejects(bootstrap({proof:'authorized-synthetic-operator',...credentials}));assert.equal(users.length,1);
});
