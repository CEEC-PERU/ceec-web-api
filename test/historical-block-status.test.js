'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { randomBytes }=require('node:crypto');
const { createTokenService }=require('../src/authorization/token-service');
const { createAuthService }=require('../src/services/auth/auth-service');
const { createAuthorizer }=require('../src/authorization/authorize');

test('legacy null block status can log in but is denied new privileged authorization',async()=>{
  const actor={user_id:7,role_id:37,client_id:null,is_blocked:null,email:'synthetic@example.test',password:'synthetic-hash'};
  const login=createAuthService({User:{findOne:async()=>actor,comparePassword:async()=>true},tokenService:createTokenService({secret:randomBytes(32)}),handleFailedLoginAttempt:async()=>{},resetFailedLoginAttempts:async()=>{}});
  assert.equal(typeof (await login({email:actor.email,password:'synthetic'})).token,'string');
  const auth=createAuthorizer({roles:{superadmin:37},permissions:{superadmin:['users.manage']}});
  assert.equal(auth({actor,operation:'users.manage',scope:{type:'global'}}).allowed,false);
});
