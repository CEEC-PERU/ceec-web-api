'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');
const {createGlobalClientRouter}=require('../src/routes/clients/globalClientRoutes');
const {createAuditedAction}=require('../src/authorization/audit');

test('global client writes fail closed without audited transaction',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)});let writes=0;
  const Client={findAll:async()=>[],findByPk:async()=>({client_id:1}),create:async()=>{writes++;return {client_id:2}},update:async()=>{writes++;return [1]}};
  const router=createGlobalClientRouter({tokenService,Client,loadUser:async()=>({user_id:7,role_id:37,client_id:null,is_blocked:false}),loadRoles:async()=>[{name:'superadmin',role_id:37}]});
  const app=express();app.use(express.json());app.use('/clients',router);const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}/clients`,headers={authorization:tokenService.sign({id:7,role:37}),'content-type':'application/json'};
  assert.equal((await fetch(base,{headers})).status,200);
  assert.equal((await fetch(base,{method:'POST',headers,body:JSON.stringify({name:'test'})})).status,503);
  assert.equal((await fetch(base+'/1',{method:'PUT',headers,body:JSON.stringify({name:'test'})})).status,503);
  assert.equal(writes,0);
});

test('client creation commits data and audit together in simulated transaction',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)});const committed=[],events=[];let failAudit=false,revokeBeforeTransaction=false,changeCatalog=false,role=37,roleName='superadmin';
  const sequelize={transaction:async fn=>{if(revokeBeforeTransaction)role=2;if(changeCatalog)roleName='admin';const tx={clients:[],events:[]};const value=await fn(tx);committed.push(...tx.clients);events.push(...tx.events);return value;}};
  const Audit={create:async(data,{transaction})=>{if(failAudit)throw Error('audit unavailable');transaction.events.push(data);}};
  const Client={findAll:async()=>committed,findByPk:async id=>committed.find(c=>c.client_id===id),create:async(data,{transaction})=>{const client={...data,client_id:committed.length+1};transaction.clients.push(client);return client;}};
  const router=createGlobalClientRouter({tokenService,Client,loadUser:async()=>({user_id:7,role_id:role,client_id:null,is_blocked:false}),loadRoles:async()=>[{name:roleName,role_id:37}],auditAction:createAuditedAction({sequelize,Audit})});
  const app=express();app.use(express.json());app.use('/clients',router);const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}/clients`,headers={authorization:tokenService.sign({id:7,role:37}),'content-type':'application/json'};
  const post=name=>fetch(base,{method:'POST',headers,body:JSON.stringify({name})});
  assert.equal((await post('synthetic')).status,201);assert.equal(committed.length,1);assert.equal(events.length,1);
  assert.equal(events[0].actor_id,7);assert.equal(events[0].client_id,1);assert.equal(events[0].resource_id,1);
  failAudit=true;assert.equal((await post('rollback')).status,503);assert.equal(committed.length,1);assert.equal(events.length,1);
  failAudit=false;changeCatalog=true;assert.equal((await post('catalog-change')).status,503);assert.equal(committed.length,1);assert.equal(events.length,1);changeCatalog=false;roleName='superadmin';
  failAudit=false;revokeBeforeTransaction=true;assert.equal((await post('revoked')).status,503);assert.equal(committed.length,1);assert.equal(events.length,1);
});
