'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const express = require('express');
const { createTokenService } = require('../src/authorization/token-service');
const { createGlobalClientRouter } = require('../src/routes/clients/globalClientRoutes');

test('global clients router authorizes current superadmin and denies unauthorized writes', async t=>{
  const tokens=createTokenService({secret:randomBytes(32)});
  let identityFailure=false;
  const users=new Map([[1,{user_id:1,role_id:1,client_id:1,is_blocked:false}],[2,{user_id:2,role_id:2,client_id:1,is_blocked:false}],[3,{user_id:3,role_id:3,client_id:1,is_blocked:false}],[9,{user_id:9,role_id:37,client_id:null,is_blocked:false}]]);
  const rows=new Map([[1,{client_id:1,name:'A'}],[2,{client_id:2,name:'B'}],[3,{client_id:3,name:'C'}]]);let writes=0,audits=0;
  const Client={findAll:async()=>[...rows.values()],findByPk:async id=>rows.get(Number(id)),create:async d=>{writes++;const x={client_id:4,...d};rows.set(4,x);return x;},update:async(d,{where})=>{writes++;rows.set(where.client_id,{...rows.get(where.client_id),...d});return [1];}};
  const auditAction=async(metadata,action)=>{const result=await action({synthetic:true});assert.equal(metadata.actor_id,9);audits++;return result;};
  const router=createGlobalClientRouter({tokenService:tokens,loadUser:async id=>{if(identityFailure)throw Error('offline');return users.get(id);},loadRoles:async()=>[{name:'superadmin',role_id:37}],Client,auditAction});
  const app=express();app.use(express.json());app.use('/global/clients',router);const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}/global/clients`;
  const req=async(id,path='',method='GET',body)=>fetch(base+path,{method,headers:{authorization:tokens.sign({id,role:users.get(id)?.role_id,client_id:users.get(id)?.client_id}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const listed=await req(9);assert.equal(listed.status,200);assert.equal((await listed.json()).length,3);
  for(const client of [1,2,3])assert.equal((await req(9,`/${client}`)).status,200);
  assert.equal((await req(9,'','POST',{name:'D'})).status,201);
  assert.equal((await req(9,'/4')).status,200);
  assert.equal((await req(9,'/4','PUT',{name:'Updated'})).status,200);
  assert.equal(audits,2);
  assert.equal((await req(9,'/999')).status,404);
  assert.equal((await req(9,'/4','DELETE')).status,404);
  let before=writes;assert.equal((await req(9,'','POST',{name:'bad',client_id:1})).status,400);assert.equal(writes,before);
  assert.equal((await fetch(base,{headers:{authorization:tokens.sign({id:9})+'x'}})).status,403);
  identityFailure=true;before=writes;assert.equal((await req(9,'','POST',{name:'bad'})).status,503);assert.equal(writes,before);identityFailure=false;
  for(const id of [1,2,3]){const before=writes;assert.equal((await req(id,'','POST',{name:'Invalid',client_id:1})).status,403);assert.equal(writes,before);}
  users.set(9,{...users.get(9),is_blocked:true});assert.equal((await req(9)).status,403);
  users.set(9,{...users.get(9),is_blocked:false,role_id:2});assert.equal((await req(9)).status,403);
});
