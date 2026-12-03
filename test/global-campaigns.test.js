'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');
const {createGlobalCampaignRouter}=require('../src/routes/campaign/globalCampaignRoutes');

test('global campaign reads are limited to current superadmin without tenant assumptions',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)});let role=37,fail=false;
  const actor=()=>({user_id:7,role_id:role,client_id:null,is_blocked:false});
  const campaignService={getAllCampaigns:async()=>fail?undefined:[{campaign_id:1,name:'Synthetic',description:'test',limit_date:'2030-01-01',internal:'hidden'}],getCampaignById:async id=>id===1?{campaign_id:1,name:'Synthetic',internal:'hidden'}:null};
  const router=createGlobalCampaignRouter({tokenService,loadUser:async()=>actor(),loadRoles:async()=>[{name:'superadmin',role_id:37}],campaignService});
  const app=express();app.use(express.json());app.use('/global/campaigns',router);const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}/global/campaigns`,headers={authorization:tokenService.sign({id:7,role:37})};
  let response=await fetch(base,{headers});assert.equal(response.status,200);assert.equal((await response.json())[0].internal,undefined);
  assert.equal((await fetch(base+'/1',{headers})).status,200);assert.equal((await fetch(base+'/2',{headers})).status,404);
  assert.equal((await fetch(base+'?client_id=1',{headers})).status,400);
  assert.equal((await fetch(base,{method:'POST',headers})).status,404);
  fail=true;assert.equal((await fetch(base,{headers})).status,503);fail=false;
  role=2;assert.equal((await fetch(base,{headers})).status,403);
});
