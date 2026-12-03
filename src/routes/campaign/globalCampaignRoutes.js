'use strict';
const {createGlobalReadRouter}=require('../../authorization/global-read-router');
const {createAuthorizer}=require('../../authorization/authorize');
const express=require('express');

// Global authorization is checked server-side; tenant context grants no access.
function createGlobalCampaignRouter({campaignService,Campaign,auditAction,...deps}) {
  const router=express.Router();
  router.use(createGlobalReadRouter({...deps,operation:'campaigns.read',idField:'campaign_id',fields:['campaign_id','name','description','limit_date'],getAll:()=>campaignService.getAllCampaigns(),getById:id=>campaignService.getCampaignById(id)}));
  if(Campaign || auditAction) {
    if(!Campaign || typeof Campaign.create!=='function' || typeof Campaign.findByPk!=='function' || typeof auditAction!=='function')throw new TypeError('Audited campaign dependencies required');
    const verifyActor=async(req,transaction,operation)=>{
      const options={transaction,lock:transaction?.LOCK?.UPDATE},actor=await deps.loadUser(req.user.id,options),roles=await deps.loadRoles(options);
      if(!actor || actor.user_id!==req.user.id || actor.role_id!==req.user.role || !Array.isArray(roles))throw Error('Access revoked');
      const global=roles.filter(r=>r.name==='superadmin');if(global.length!==1 || roles.filter(r=>r.role_id===global[0].role_id).length!==1)throw Error('Invalid role catalog');
      const authorize=createAuthorizer({roles:{superadmin:global[0].role_id},permissions:{superadmin:[operation]}});
      if(!authorize({actor,operation,scope:{type:'global'}}).allowed)throw Error('Access revoked');
    };
    router.post('/',async(req,res)=>{try{
      const b=req.body;if(!b || typeof b!=='object' || Array.isArray(b) || Object.keys(b).some(k=>!['name','description'].includes(k)) || typeof b.name!=='string' || !b.name.trim() || b.name.length>100 || !(b.description===undefined || b.description===null || (typeof b.description==='string' && b.description.length<=5000)))return res.sendStatus(400);
      const result=await auditAction({actor_id:req.user.id,operation:'campaigns.create',resource_type:'campaign',client_id:null,result:'success'},async transaction=>{
        await verifyActor(req,transaction,'campaigns.create');
        const campaign=await Campaign.create({name:b.name.trim(),description:b.description??null},{transaction});
        return {resource_id:campaign.campaign_id,campaign};
      });
      return res.status(201).json({campaign_id:result.campaign.campaign_id,name:result.campaign.name,description:result.campaign.description});
    }catch(_){return res.sendStatus(503);}});
    router.put('/:id',async(req,res)=>{try{
      const raw=req.params.id,id=Number(raw),b=req.body;
      if(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(id)||!b||typeof b!=='object'||Array.isArray(b)||!Object.keys(b).length||Object.keys(b).some(k=>!['name','description'].includes(k))||(b.name!==undefined&&(typeof b.name!=='string'||!b.name.trim()||b.name.length>100))||(b.description!==undefined&&b.description!==null&&(typeof b.description!=='string'||b.description.length>5000)))return res.sendStatus(400);
      await auditAction({actor_id:req.user.id,operation:'campaigns.update',resource_type:'campaign',resource_id:id,client_id:null,result:'success'},async transaction=>{
        await verifyActor(req,transaction,'campaigns.update');
        const campaign=await Campaign.findByPk(id,{transaction,lock:transaction?.LOCK?.UPDATE});
        if(!campaign){const error=Error('Not found');error.code='CAMPAIGN_NOT_FOUND';throw error;}
        await campaign.update({...('name' in b?{name:b.name.trim()}:{}),...('description' in b?{description:b.description}:{})},{transaction});
      });return res.json({ok:true});
    }catch(error){return res.sendStatus(error.code==='CAMPAIGN_NOT_FOUND'?404:503);}});
  }
  return router;
}
module.exports={createGlobalCampaignRouter};
