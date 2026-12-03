'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),express=require('express');
const front=path.resolve(__dirname,'../../mind-bloom');const ts=require(path.join(front,'node_modules/typescript'));
function loadFront(file){const source=fs.readFileSync(path.join(front,file),'utf8'),m={exports:{}};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:m,exports:m.exports,Number,Set});return m.exports;}
const {createTokenService}=require('../src/authorization/token-service');const {createAuthService}=require('../src/services/auth/auth-service');const {createSuperAdminRouter}=require('../src/routes/superadmin');
test('synthetic login integrates real JWT, isolated routes and frontend service contracts',async t=>{
 const tokenService=createTokenService({secret:randomBytes(32)}),roles=[{role_id:1,name:'student'},{role_id:2,name:'admin'},{role_id:3,name:'useradmin'},{role_id:4,name:'superadmin'}];
 let actor={user_id:64,email:'synthetic@example.test',role_id:4,client_id:null,is_blocked:false,password:'synthetic-hash'};const clients=[{client_id:5,name:'Synthetic client'}],events=[];
 const sequelize={transaction:async work=>{const pending=[];const value=await work({pending});events.push(...pending);return value;}};
 const User={sequelize,findOne:async()=>actor,comparePassword:async(password)=>password==='synthetic-password',findByPk:async id=>id===64?actor:null,findAll:async()=>[actor]};
 const Role={sequelize,findAll:async()=>roles},Client={sequelize,findAll:async()=>clients,findByPk:async id=>clients.find(c=>c.client_id===id)};
 const Audit={sequelize,create:async(event,{transaction})=>transaction.pending.push(event)};
 const login=createAuthService({User,tokenService,handleFailedLoginAttempt:async()=>{},resetFailedLoginAttempts:async()=>{}});
 const app=express();app.use(express.json());app.post('/login',async(req,res)=>{const result=await login(req.body);res.status(result.code||200).json(result);});
 app.use('/api/superadmin',createSuperAdminRouter({tokenService,sequelize,Audit,User,Role,Client}));
 const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base=`http://127.0.0.1:${server.address().port}`;
 const response=await fetch(base+'/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'synthetic@example.test',password:'synthetic-password'})});assert.equal(response.status,200);const {token}=await response.json();
 const {createSuperAdminService}=loadFront('src/services/superAdmin.service.ts'),{isGlobalIdentity,isVerifiedGlobalSession}=loadFront('src/navigation/superAdminAccess.ts');
 const service=createSuperAdminService(async request=>{const r=await fetch(base+request.path,{method:request.method,headers:request.headers,signal:request.signal});return {status:r.status,data:await r.json()};},()=>token);
 assert.equal(isGlobalIdentity(await service.getIdentity(),64),true);assert.equal(isVerifiedGlobalSession({token,id:64},token,64),true);
 assert.equal((await service.listClients()).length,1);const users=await service.listUsers();assert.equal(users.length,1);assert.equal(users[0].password,undefined);assert.equal((await service.listAssignableRoles()).length,3);
 actor={...actor,role_id:2};await assert.rejects(service.getIdentity());assert.equal(events.length,0);
});
