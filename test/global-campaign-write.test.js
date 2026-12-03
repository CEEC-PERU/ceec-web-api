'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{randomBytes}=require('node:crypto'),express=require('express');
const {createTokenService}=require('../src/authorization/token-service');const {createGlobalCampaignRouter}=require('../src/routes/campaign/globalCampaignRoutes');const {createAuditedAction}=require('../src/authorization/audit');
test('global campaign creation is authorized, audited and fail-closed',async t=>{
 const tokenService=createTokenService({secret:randomBytes(32)});let role=4,failAudit=false,revokeDuring=false,writes=0;const events=[];
 const loadUser=async()=>({user_id:64,role_id:role,client_id:null,is_blocked:false}),loadRoles=async()=>[{name:'superadmin',role_id:4}];
 const sequelize={transaction:async fn=>{const transaction={ops:[],LOCK:{UPDATE:'UPDATE'}};if(revokeDuring)role=2;const value=await fn(transaction);transaction.ops.forEach(f=>f());return value;}};
 const Audit={create:async(event,{transaction})=>{if(failAudit)throw Error('synthetic');transaction.ops.push(()=>events.push(event));}};
 const Campaign={create:async(data,{transaction})=>{transaction.ops.push(()=>writes++);return {campaign_id:3,...data};}};
 const service={getAllCampaigns:async()=>[],getCampaignById:async()=>null};const app=express();app.use(express.json());app.use('/campaigns',createGlobalCampaignRouter({tokenService,loadUser,loadRoles,campaignService:service,Campaign,auditAction:createAuditedAction({sequelize,Audit})}));
 const server=app.listen(0,'127.0.0.1');await new Promise((r,j)=>{server.once('listening',r);server.once('error',j)});t.after(()=>new Promise(r=>server.close(r)));
 const base=`http://127.0.0.1:${server.address().port}/campaigns`,headers={authorization:tokenService.sign({id:64,role:4}),'content-type':'application/json'},post=(body,h=headers)=>fetch(base,{method:'POST',headers:h,body:JSON.stringify(body)});
 assert.equal((await post({name:'Synthetic'}, {'content-type':'application/json'})).status,401);assert.equal(writes,0);
 assert.equal((await post({name:'Synthetic',role_id:4})).status,400);assert.equal(writes,0);
 failAudit=true;assert.equal((await post({name:'Synthetic'})).status,503);assert.equal(writes,0);failAudit=false;
 revokeDuring=true;assert.equal((await post({name:'Synthetic'})).status,503);assert.equal(writes,0);revokeDuring=false;role=4;
 const response=await post({name:'Synthetic'});assert.equal(response.status,201);assert.equal((await response.json()).campaign_id,3);assert.equal(writes,1);assert.equal(events[0].operation,'campaigns.create');
 role=2;assert.equal((await post({name:'Synthetic'})).status,403);assert.equal((await post({name:'Synthetic'},{authorization:tokenService.sign({id:64,role:2}),'content-type':'application/json'})).status,403);assert.equal(writes,1);
});
