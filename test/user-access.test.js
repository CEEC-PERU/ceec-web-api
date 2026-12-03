'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createUserAccessGuard } = require('../src/authorization/user-access');
const roles = [{role_id:1,name:'student'},{role_id:2,name:'admin'},{role_id:3,name:'useradmin'},{role_id:37,name:'superadmin'}];
const users = new Map([[1,{user_id:1,role_id:1,client_id:10,is_blocked:false}], [2,{user_id:2,role_id:2,client_id:10,is_blocked:false}], [3,{user_id:3,role_id:3,client_id:10,is_blocked:false}], [37,{user_id:37,role_id:37,client_id:null,is_blocked:false}], [40,{user_id:40,role_id:1,client_id:20,is_blocked:false}]]);
const bodies = {student:{email:'s@example.test',password:'synthetic',role_id:1,client_id:10}, useradmin:{email:'u@example.test',password:'synthetic',role_id:3,client_id:10}};

test('user management guards apply current identity, roles and tenant to real HTTP routes', async (t) => {
  let writes = 0, actorId = 2, fail = false;
  const deps = { loadUser: async id => {if(fail) throw Error('offline');return users.get(id);}, loadRoles: async () => roles, clientExists: async id => [10,20].includes(id) };
  const app=express(); app.use(express.json());
  app.use((req,res,next)=>{if(actorId===null)return res.sendStatus(401);req.user={id:actorId,role:37,client_id:20};next();});
  for(const [method,path,action] of [['post','/new','create'],['post','/createuserAdmin','createUserAdmin'],['put','/users/:id','update'],['get','/users/:id','read']]) {
    app[method](path,createUserAccessGuard({ ...deps, action }), (req,res)=>{writes++;res.json({ok:true});});
  }
  const server=app.listen(0,'127.0.0.1'); await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url=`http://127.0.0.1:${server.address().port}`;
  const req=async (method,path,body)=> (await fetch(url+path,{method,headers:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})})).status;
  async function denied(actor,method,path,body){actorId=actor;let before=writes;assert.notEqual(await req(method,path,body),200);assert.equal(writes,before);}
  await denied(null,'POST','/new',bodies.student);
  await denied(1,'POST','/new',{...bodies.student,role_id:2});
  actorId=3; assert.equal(await req('POST','/new',bodies.student),200);
  await denied(3,'POST','/new',{...bodies.student,role_id:2});
  actorId=2; assert.equal(await req('POST','/new',bodies.useradmin),200);
  await denied(2,'POST','/new',{...bodies.student,role_id:37});
  await denied(1,'PUT','/users/1',{role_id:37});
  await denied(1,'PUT','/users/1',{client_id:20});
  await denied(2,'PUT','/users/40',{email:'updated@example.test'});
  actorId=37; assert.equal(await req('POST','/new',{...bodies.student,client_id:20}),200);
  assert.equal(await req('PUT','/users/40',{email:'updated@example.test'}),200);
  await denied(37,'POST','/new',{...bodies.student,role_id:37});
  await denied(37,'POST','/createuserAdmin',{...bodies.useradmin,role_id:37});
  actorId=1; assert.equal(await req('PUT','/users/1',{email:'updated@example.test'}),200);
  assert.equal(await req('GET','/users/1'),200);
  await denied(1,'GET','/users/40');
  actorId=2; assert.equal(await req('GET','/users/1'),200);
  await denied(2,'GET','/users/40');
  users.set(2,{...users.get(2),is_blocked:true}); await denied(2,'POST','/new',bodies.student);
  users.set(2,{...users.get(2),is_blocked:false,role_id:1}); await denied(2,'POST','/new',bodies.useradmin);
  fail=true; await denied(37,'POST','/new',bodies.student); fail=false;
});
