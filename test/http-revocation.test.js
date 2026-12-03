'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { randomBytes }=require('node:crypto');
const { createTokenService }=require('../src/authorization/token-service');
const { createAuthenticationMiddleware }=require('../src/middlewares/authenticationMiddleware');

test('HTTP authentication reloads identity and fails closed on block, role revocation and errors',async()=>{
  const tokenService=createTokenService({secret:randomBytes(32)});
  const token=tokenService.sign({id:7,role:2,client_id:10});
  let user={user_id:7,role_id:2,client_id:10,is_blocked:false},fail=false;
  const guard=createAuthenticationMiddleware({tokenService,loadUser:async()=>{if(fail)throw Error('unavailable');return user;}});
  async function run(){let passed=0;const req={header:()=>token};const res={code:200,status(n){this.code=n;return this;},json(){return this;}};await guard(req,res,()=>passed++);return {code:res.code,passed};}
  assert.deepEqual(await run(),{code:200,passed:1});
  user={...user,is_blocked:true};assert.deepEqual(await run(),{code:403,passed:0});
  user={...user,is_blocked:false,role_id:1};assert.deepEqual(await run(),{code:403,passed:0});
  user={...user,role_id:2,client_id:20};assert.deepEqual(await run(),{code:403,passed:0});
  fail=true;assert.deepEqual(await run(),{code:503,passed:0});
});
