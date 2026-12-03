'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createUserListGuard}=require('../src/authorization/user-list-guard');

test('legacy user lists derive tenant scope from current authorized user',async()=>{
  const roles=[{name:'student',role_id:1},{name:'admin',role_id:2},{name:'useradmin',role_id:3},{name:'superadmin',role_id:37}];let actor={user_id:7,role_id:2,client_id:10,is_blocked:false};
  const guard=createUserListGuard({loadUser:async()=>actor,loadRoles:async()=>roles});
  async function call(){const req={user:{id:7,role:37,client_id:20}};let next=0;const res={code:200,sendStatus(n){this.code=n;return this;}};await guard(req,res,()=>next++);return {req,res,next};}
  let r=await call();assert.equal(r.next,1);assert.deepEqual(r.req.userListScope,{clientId:10,roleIds:[1,2,3],studentRoleId:1,useradminRoleId:3});
  actor={...actor,role_id:3};assert.equal((await call()).next,1);
  for(const role of [1,37,99]){actor={...actor,role_id:role};r=await call();assert.equal(r.next,0);assert.equal(r.res.code,403);}
  actor={...actor,role_id:2,is_blocked:true};assert.equal((await call()).next,0);
  actor={...actor,is_blocked:false,client_id:null};assert.equal((await call()).next,0);
});

test('client-scoped statistic rejects another client or malformed parameter',async()=>{
  const actor={user_id:7,role_id:2,client_id:10,is_blocked:false},roles=[{name:'student',role_id:1},{name:'admin',role_id:2},{name:'useradmin',role_id:3}];
  const guard=createUserListGuard({loadUser:async()=>actor,loadRoles:async()=>roles,clientParam:'client_id'});
  async function call(value){let next=0;const req={user:{id:7},params:{client_id:value}},res={code:200,sendStatus(n){this.code=n;return this;}};await guard(req,res,()=>next++);return {code:res.code,next};}
  assert.equal((await call('10')).next,1);assert.equal((await call('20')).code,403);assert.equal((await call('10x')).code,403);
});
