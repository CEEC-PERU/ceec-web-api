'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');const {createSuperAdminRouter}=require('../src/routes/superadmin');

test('unmounted composition exposes backend-authorized identity and audited global operations',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)}),users=new Map([[7,{user_id:7,role_id:37,client_id:null,is_blocked:false,email:'root@example.test'}]]),clients=new Map(),audits=[];
  const roles=[{role_id:1,name:'student'},{role_id:2,name:'admin'},{role_id:3,name:'useradmin'},{role_id:37,name:'superadmin'}];
  const sequelize={transaction:async work=>{const tx={ops:[],audits:[]};const result=await work(tx);tx.ops.forEach(op=>op());audits.push(...tx.audits);return result;}};
  const Audit={sequelize,create:async(event,{transaction})=>transaction.audits.push(event)};
  const User={findByPk:async id=>users.get(id),findAll:async()=>[...users.values()],create:async(data,{transaction})=>{const user={...data,user_id:8};transaction.ops.push(()=>users.set(8,user));return user;},update:async()=>[0]};
  const Client={findAll:async()=>[...clients.values()],findByPk:async id=>clients.get(id),create:async(data,{transaction})=>{const client={...data,client_id:4};transaction.ops.push(()=>clients.set(4,client));return client;},update:async()=>[0]};
  const Role={findAll:async()=>roles};User.sequelize=sequelize;Client.sequelize=sequelize;Role.sequelize=sequelize;
  assert.throws(()=>createSuperAdminRouter({tokenService,sequelize,Audit,User:{...User,sequelize:{}},Client,Role}));
  const router=createSuperAdminRouter({tokenService,sequelize,Audit,User,Client,Role,hashPassword:async()=>'<synthetic-hash>'});
  const app=express();app.use(express.json());app.use('/api/superadmin',router);const server=app.listen(0,'127.0.0.1');await new Promise((r,j)=>{server.once('listening',r);server.once('error',j)});t.after(()=>new Promise(r=>server.close(r)));
  const base=`http://127.0.0.1:${server.address().port}/api/superadmin`,headers={authorization:tokenService.sign({id:7,role:37}),'content-type':'application/json'};
  assert.equal((await (await fetch(base+'/identity',{headers})).json()).global,true);
  assert.equal((await (await fetch(base+'/identity/roles',{headers})).json()).length,3);
  let response=await fetch(base+'/clients',{method:'POST',headers,body:JSON.stringify({name:'Synthetic client'})});assert.equal(response.status,201);
  response=await fetch(base+'/users',{method:'POST',headers,body:JSON.stringify({email:'synthetic@example.test',password:'synthetic-password',role_id:1,client_id:4})});assert.equal(response.status,201);assert.equal((await response.json()).password,undefined);
  assert.equal(audits.length,2);assert.equal(JSON.stringify(audits).includes('password'),false);
  assert.equal((await fetch(base+'/campaigns',{headers})).status,404);
});
