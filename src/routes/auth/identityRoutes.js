'use strict';
const express = require('express');
const {createAuthenticationMiddleware} = require('../../middlewares/authenticationMiddleware');
const {createAuthorizer} = require('../../authorization/authorize');
const rolesAllowed = ['student','admin','useradmin','superadmin'];
const valid = value => Number.isSafeInteger(value) && value > 0;

// Unmounted factory: identity must be loaded afresh and may never be supplied
// by the caller. This endpoint is not a substitute for endpoint authorization.
function createIdentityRouter({tokenService,loadUser,loadRoles}) {
  if(!tokenService || typeof loadUser!=='function' || typeof loadRoles!=='function') throw new TypeError('Missing identity dependencies');
  const router = express.Router();
  router.use(createAuthenticationMiddleware({tokenService,loadUser}));
  router.use(async(req,res,next)=>{
    try {
      const actor=await loadUser(req.user.id), roles=await loadRoles();
      if(!actor || actor.user_id!==req.user.id || actor.is_blocked!==false || actor.role_id!==req.user.role ||
         (actor.client_id??null)!==(req.user.client_id??null) || !Array.isArray(roles))return res.sendStatus(403);
      const matches=roles.filter(role=>role.role_id===actor.role_id && rolesAllowed.includes(role.name));
      if(matches.length!==1 || !valid(matches[0].role_id) || roles.filter(role=>role.role_id===actor.role_id).length!==1 || roles.filter(role=>role.name===matches[0].name).length!==1)return res.sendStatus(403);
      const role=matches[0].name;
      res.locals.identityActor=actor;
      res.locals.identityRoles=roles;
      res.locals.identityRole=role;
      return next();
    }catch(_){return res.sendStatus(503);}
  });
  router.get('/', async(req,res)=>{
    try {
      const actor=res.locals.identityActor,role=res.locals.identityRole;
      let global=false;
      if(role==='superadmin') {
        const authorize=createAuthorizer({roles:{superadmin:actor.role_id},permissions:{superadmin:['identity.read']}});
        global=authorize({actor,operation:'identity.read',scope:{type:'global'}}).allowed;
      }
      res.set('Cache-Control','no-store');
      return res.json({id:actor.user_id,role,global});
    }catch(_){return res.sendStatus(503);}
  });
  router.get('/roles', (req,res)=>{
    if(res.locals.identityRole!=='superadmin')return res.sendStatus(403);
    const permitted=['student','admin','useradmin'];
    const rows=res.locals.identityRoles.filter(role=>permitted.includes(role.name));
    if(rows.length!==3 || permitted.some(name=>rows.filter(role=>role.name===name).length!==1) ||
       rows.some(role=>!valid(role.role_id) || res.locals.identityRoles.filter(other=>other.role_id===role.role_id).length!==1))return res.sendStatus(503);
    res.set('Cache-Control','no-store');
    return res.json(rows.map(role=>({id:role.role_id,name:role.name})));
  });
  return router;
}
module.exports={createIdentityRouter};
