'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');const {createIdentityRouter}=require('../src/routes/auth/identityRoutes');

test('current backend identity controls global capability without a fixed superadmin ID',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)}),roles=[{name:'student',role_id:1},{name:'admin',role_id:2},{name:'useradmin',role_id:3},{name:'superadmin',role_id:37}];
  let actor={user_id:7,role_id:37,client_id:null,is_blocked:false};
  const app=express();app.use('/identity',createIdentityRouter({tokenService,loadUser:async()=>actor,loadRoles:async()=>roles}));
  const server=app.listen(0,'127.0.0.1');await new Promise((r,j)=>{server.once('listening',r);server.once('error',j)});t.after(()=>new Promise(r=>server.close(r)));
  const url=`http://127.0.0.1:${server.address().port}/identity`,get=token=>fetch(url,{headers:{authorization:token}});
  let response=await get(tokenService.sign({id:7,role:37}));assert.equal(response.status,200);assert.equal((await response.json()).global,true);
  response=await fetch(url+'/roles',{headers:{authorization:tokenService.sign({id:7,role:37})}});assert.equal(response.status,200);const available=await response.json();assert.deepEqual(available.map(r=>r.name),['student','admin','useradmin']);
  for(const role of [1,2,3]){actor={...actor,role_id:role};response=await get(tokenService.sign({id:7,role}));assert.equal((await response.json()).global,false);}
  response=await fetch(url+'/roles',{headers:{authorization:tokenService.sign({id:7,role:3})}});assert.equal(response.status,403);
  actor={...actor,role_id:2};assert.equal((await get(tokenService.sign({id:7,role:37}))).status,403);
  actor={...actor,is_blocked:true};assert.equal((await get(tokenService.sign({id:7,role:2}))).status,403);
});
