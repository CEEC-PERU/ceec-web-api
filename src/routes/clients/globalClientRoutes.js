'use strict';
const express=require('express');
const { createAuthenticationMiddleware }=require('../../middlewares/authenticationMiddleware');
const { createAuthorizer }=require('../../authorization/authorize');
const { createClientService }=require('../../services/clients/clientsService');
const valid=n=>Number.isSafeInteger(n)&&n>0;

// Factory only: deliberately not mounted by the application.
function createGlobalClientRouter({tokenService,loadUser,loadRoles,Client,auditAction}) {
  if(!tokenService || typeof loadUser!=='function' || typeof loadRoles!=='function' || !Client) throw new TypeError('Missing dependencies');
  const router=express.Router(),service=createClientService(Client);
  router.use(createAuthenticationMiddleware({tokenService,loadUser}));
  router.use(async(req,res,next)=>{
    try {
      const actor=await loadUser(req.user.id), rows=await loadRoles();
      if(!actor || actor.user_id!==req.user.id || actor.is_blocked!==false || !Array.isArray(rows))return res.sendStatus(403);
      const matches=rows.filter(r=>r.name==='superadmin');
      if(matches.length!==1 || !valid(matches[0].role_id))return res.sendStatus(403);
      const authorize=createAuthorizer({roles:{superadmin:matches[0].role_id},permissions:{superadmin:['clients.manage']}});
      if(!authorize({actor,operation:'clients.manage',scope:{type:'global'}}).allowed)return res.sendStatus(403);
      res.locals.actorId=actor.user_id;
      res.locals.actorRole=actor.role_id;
      return next();
    }catch(_){return res.sendStatus(503);}
  });
  const name=req=>req.body && typeof req.body==='object' && !Array.isArray(req.body) && Object.keys(req.body).length===1 && typeof req.body.name==='string' && req.body.name.trim().length>0 && req.body.name.length<=100;
  router.get('/',async(req,res)=>{try{return res.json(await service.getAll());}catch(_){return res.sendStatus(503);}});
  router.get('/:id',async(req,res)=>{try{if(!/^[1-9]\d*$/.test(req.params.id)||!valid(Number(req.params.id)))return res.sendStatus(400);const client=await service.getById(Number(req.params.id));return client?res.json(client):res.sendStatus(404);}catch(_){return res.sendStatus(503);}});
  const verifyActor=async(res,transaction)=>{const options={transaction,lock:transaction?.LOCK?.UPDATE};const actor=await loadUser(res.locals.actorId,options),roles=await loadRoles(options);if(!actor||actor.user_id!==res.locals.actorId||actor.is_blocked!==false||actor.role_id!==res.locals.actorRole||!Array.isArray(roles))throw new Error('Access revoked');const global=roles.filter(role=>role.name==='superadmin');if(global.length!==1||global[0].role_id!==actor.role_id||roles.filter(role=>role.role_id===actor.role_id).length!==1)throw new Error('Global role changed');};
  router.post('/',async(req,res)=>{try{if(!name(req))return res.sendStatus(400);if(typeof auditAction!=='function')return res.sendStatus(503);const result=await auditAction({actor_id:res.locals.actorId,operation:'clients.create',resource_type:'client',client_id:null,result:'success'},async transaction=>{await verifyActor(res,transaction);const client=await service.create({name:req.body.name.trim()},{transaction});return {resource_id:client.client_id,client_id:client.client_id,client};});return res.status(201).json(result.client);}catch(_){return res.sendStatus(503);}});
  router.put('/:id',async(req,res)=>{try{if(!/^[1-9]\d*$/.test(req.params.id)||!valid(Number(req.params.id))||!name(req))return res.sendStatus(400);if(typeof auditAction!=='function')return res.sendStatus(503);const id=Number(req.params.id);const client=await service.getById(id);if(!client)return res.sendStatus(404);await auditAction({actor_id:res.locals.actorId,operation:'clients.update',resource_type:'client',resource_id:id,client_id:id,result:'success'},async transaction=>{await verifyActor(res,transaction);const updated=await service.update(id,{name:req.body.name.trim()},{transaction});if(updated[0]!==1)throw new Error('Client not updated');});return res.json({ok:true});}catch(_){return res.sendStatus(503);}});
  return router;
}
module.exports={createGlobalClientRouter};
