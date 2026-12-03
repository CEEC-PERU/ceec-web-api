'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');const {createAuditedAction,createAuditDecisionRecorder}=require('../src/authorization/audit');
const {createIdentityRouter}=require('../src/routes/auth/identityRoutes');const {createGlobalClientRouter}=require('../src/routes/clients/globalClientRoutes');const {createGlobalUserRouter}=require('../src/routes/users/globalUserRoutes');

test('one authorized identity manages synthetic clients and users through audited isolated routes',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)}),roles=[{role_id:1,name:'student'},{role_id:2,name:'admin'},{role_id:3,name:'useradmin'},{role_id:37,name:'superadmin'}];
  const users=new Map([[7,{user_id:7,email:'root@example.test',role_id:37,client_id:null,is_blocked:false}]]),clients=new Map([[1,{client_id:1,name:'A'}],[2,{client_id:2,name:'B'}]]),events=[];
  let nextClient=3,nextUser=8;
  const sequelize={transaction:async fn=>{const tx={ops:[],events:[]};const result=await fn(tx);for(const operation of tx.ops)operation();events.push(...tx.events);return result;}};
  const Audit={create:async(event,{transaction})=>transaction.events.push(event)};
  const Client={findAll:async()=>[...clients.values()],findByPk:async id=>clients.get(Number(id)),create:async(data,{transaction})=>{const c={client_id:nextClient++,...data};transaction.ops.push(()=>clients.set(c.client_id,c));return c;},update:async(data,{where,transaction})=>{if(!clients.has(where.client_id))return [0];transaction.ops.push(()=>clients.set(where.client_id,{...clients.get(where.client_id),...data}));return [1];}};
  const User={findByPk:async id=>users.get(Number(id)),findAll:async q=>[...users.values()].filter(u=>(!q.where?.client_id||u.client_id===q.where.client_id)&&(!q.where?.role_id||u.role_id===q.where.role_id)),create:async(data,{transaction})=>{const u={user_id:nextUser++,...data};transaction.ops.push(()=>users.set(u.user_id,u));return u;},update:async(data,{where,transaction})=>{const u=users.get(where.user_id);if(!u||u.role_id!==where.role_id)return [0];transaction.ops.push(()=>users.set(u.user_id,{...u,...data}));return [1];}};
  const loadUser=async id=>users.get(Number(id)),loadRoles=async()=>roles,auditAction=createAuditedAction({sequelize,Audit}),recordDecision=createAuditDecisionRecorder({sequelize,Audit});
  const app=express();app.use(express.json());app.use('/identity',createIdentityRouter({tokenService,loadUser,loadRoles}));app.use('/clients',createGlobalClientRouter({tokenService,loadUser,loadRoles,Client,auditAction}));app.use('/users',createGlobalUserRouter({tokenService,User,loadRoles,clientExists:async id=>clients.has(id),auditAction,recordDecision,hashPassword:async()=>'<synthetic-hash>'}));
  const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}`,headers={authorization:tokenService.sign({id:7,role:37}),'content-type':'application/json'};
  const request=(path,method='GET',body)=>fetch(base+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
  assert.equal((await (await request('/identity')).json()).global,true);
  assert.equal((await (await request('/clients')).json()).length,2);
  let response=await request('/clients','POST',{name:'Synthetic C'});assert.equal(response.status,201);const client=await response.json();
  response=await request('/users','POST',{email:'student@example.test',password:'synthetic-password',client_id:client.client_id,role_id:1});assert.equal(response.status,201);const student=await response.json();assert.equal(student.password,undefined);
  assert.equal((await (await request(`/users?client_id=${client.client_id}`)).json()).length,1);
  assert.equal((await request(`/users/${student.user_id}/block`,'PUT',{is_blocked:true})).status,200);
  const eventCount=events.length;assert.equal((await request(`/users/${student.user_id}/role`,'PUT',{role_id:37})).status,403);assert.equal(events.length,eventCount+1);assert.equal(events.at(-1).result,'denied');
  users.set(7,{...users.get(7),role_id:2});assert.equal((await request('/clients')).status,403);
  assert.equal(JSON.stringify(events).includes('synthetic-password'),false);
});
