'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createProfileGuard } = require('../src/authorization/profile-access');

test('profile authorization scopes actor, target and fields without writes', async () => {
  const roles = [{name:'student',role_id:1},{name:'admin',role_id:2},{name:'useradmin',role_id:3},{name:'superadmin',role_id:37}];
  const users = new Map([[1,{user_id:1,role_id:1,client_id:10,is_blocked:false}],[2,{user_id:2,role_id:2,client_id:10,is_blocked:false}],[3,{user_id:3,role_id:1,client_id:20,is_blocked:false}],[37,{user_id:37,role_id:37,client_id:null,is_blocked:false}]]);
  const deps={loadUser:async id=>users.get(id),loadRoles:async()=>roles,loadProfile:async id=>id===9?{user_id:1}:null};
  const check=async(actor,action,params,body)=>{let called=0;const res={statusCode:0,sendStatus(n){this.statusCode=n;return this;}};await createProfileGuard({...deps,action})({user:{id:actor},params,body},res,()=>called++);return {called,status:res.statusCode};};
  assert.equal((await check(1,'readUser',{userId:'1'})).called,1);
  assert.equal((await check(1,'readUser',{userId:'3'})).called,0);
  assert.equal((await check(2,'readUser',{userId:'1'})).called,1);
  assert.equal((await check(2,'readUser',{userId:'3'})).called,0);
  assert.equal((await check(37,'readUser',{userId:'3'})).called,1);
  assert.equal((await check(1,'writeUser',{user_id:'1'},{first_name:'Test'})).called,1);
  assert.equal((await check(1,'writeUser',{user_id:'1'},{user_id:3})).called,0);
  assert.equal((await check(1,'readProfile',{profileId:'9'})).called,1);
  assert.equal((await check(3,'readProfile',{profileId:'9'})).called,0);
  users.set(1,{...users.get(1),is_blocked:null});
  assert.equal((await check(1,'readUser',{userId:'1'})).called,0);
  users.set(1,{...users.get(1),is_blocked:true});
  assert.equal((await check(1,'readUser',{userId:'1'})).called,0);
  users.set(1,{...users.get(1),is_blocked:false,role_id:3});
  assert.equal((await check(1,'readUser',{userId:'3'})).called,0);
});
