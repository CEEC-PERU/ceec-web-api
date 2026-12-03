'use strict';
const {createGlobalReadRouter}=require('../../authorization/global-read-router');
const {createAuthorizer}=require('../../authorization/authorize');
const express=require('express');

// Unmounted global reads. Client ownership and all mutations remain disabled.
function createGlobalCampaignRouter({campaignService,Campaign,auditAction,...deps}) {
  const router=express.Router();
  router.use(createGlobalReadRouter({...deps,operation:'campaigns.read',idField:'campaign_id',fields:['campaign_id','name','description','limit_date'],getAll:()=>campaignService.getAllCampaigns(),getById:id=>campaignService.getCampaignById(id)}));
  if(Campaign || auditAction) {
    if(!Campaign || typeof Campaign.create!=='function' || typeof auditAction!=='function')throw new TypeError('Audited campaign dependencies required');
    router.post('/',async(req,res)=>{try{
      const b=req.body;if(!b || typeof b!=='object' || Array.isArray(b) || Object.keys(b).some(k=>!['name','description'].includes(k)) || typeof b.name!=='string' || !b.name.trim() || b.name.length>100 || !(b.description===undefined || b.description===null || (typeof b.description==='string' && b.description.length<=5000)))return res.sendStatus(400);
      const result=await auditAction({actor_id:req.user.id,operation:'campaigns.create',resource_type:'campaign',client_id:null,result:'success'},async transaction=>{
        const options={transaction,lock:transaction?.LOCK?.UPDATE},actor=await deps.loadUser(req.user.id,options),roles=await deps.loadRoles(options);
        if(!actor || actor.user_id!==req.user.id || actor.role_id!==req.user.role || !Array.isArray(roles))throw Error('Access revoked');
        const global=roles.filter(r=>r.name==='superadmin');if(global.length!==1 || roles.filter(r=>r.role_id===global[0].role_id).length!==1)throw Error('Invalid role catalog');
        const authorize=createAuthorizer({roles:{superadmin:global[0].role_id},permissions:{superadmin:['campaigns.create']}});
        if(!authorize({actor,operation:'campaigns.create',scope:{type:'global'}}).allowed)throw Error('Access revoked');
        const campaign=await Campaign.create({name:b.name.trim(),description:b.description??null},{transaction});
        return {resource_id:campaign.campaign_id,campaign};
      });
      return res.status(201).json({campaign_id:result.campaign.campaign_id,name:result.campaign.name,description:result.campaign.description});
    }catch(_){return res.sendStatus(503);}});
  }
  return router;
}
module.exports={createGlobalCampaignRouter};
