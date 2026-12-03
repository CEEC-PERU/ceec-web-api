'use strict';
const express=require('express');
const {createAuthenticationMiddleware}=require('../middlewares/authenticationMiddleware');
const {createAuthorizer}=require('./authorize');
const valid=n=>Number.isSafeInteger(n)&&n>0;

// Read-only, global-only factory. Never infer tenant ownership from user input.
function createGlobalReadRouter({tokenService,loadUser,loadRoles,getAll,getById,operation,idField,fields}) {
  if(!tokenService || [loadUser,loadRoles,getAll,getById].some(f=>typeof f!=='function') ||
     !/^[a-z]+\.read$/.test(operation||'') || !/^[a-z_]+$/.test(idField||'') || !Array.isArray(fields) ||
     !fields.includes(idField) || fields.some(f=>typeof f!=='string'||!/^[a-z_]+$/.test(f)))throw new TypeError('Invalid global read configuration');
  const project=item=>Object.fromEntries(fields.map(field=>[field,item[field]]));
  const router=express.Router();router.use(createAuthenticationMiddleware({tokenService,loadUser}));
  router.use(async(req,res,next)=>{try{
    const actor=await loadUser(req.user.id),roles=await loadRoles();
    if(!actor||actor.user_id!==req.user.id||actor.is_blocked!==false||!Array.isArray(roles))return res.sendStatus(403);
    const global=roles.filter(r=>r.name==='superadmin');if(global.length!==1||!valid(global[0].role_id))return res.sendStatus(403);
    const authorize=createAuthorizer({roles:{superadmin:global[0].role_id},permissions:{superadmin:[operation]}});
    if(!authorize({actor,operation,scope:{type:'global'}}).allowed)return res.sendStatus(403);
    return next();
  }catch(_){return res.sendStatus(503);}});
  router.get('/',async(req,res)=>{try{if(Object.keys(req.query).length)return res.sendStatus(400);const items=await getAll();if(!Array.isArray(items)||items.some(item=>!item||!valid(item[idField])))return res.sendStatus(503);return res.json(items.map(project));}catch(_){return res.sendStatus(503);}});
  router.get('/:id',async(req,res)=>{try{if(!/^[1-9]\d*$/.test(req.params.id)||!valid(Number(req.params.id)))return res.sendStatus(400);const id=Number(req.params.id),item=await getById(id);if(item===undefined)return res.sendStatus(503);if(item===null)return res.sendStatus(404);if(item[idField]!==id)return res.sendStatus(503);return res.json(project(item));}catch(_){return res.sendStatus(503);}});
  return router;
}
module.exports={createGlobalReadRouter};
