'use strict';
const express=require('express');
const { createAuthenticationMiddleware }=require('../../middlewares/authenticationMiddleware');
const { createAuthorizer }=require('../../authorization/authorize');
const { createUserCore }=require('../../services/users/userCore');
const valid=n=>Number.isSafeInteger(n)&&n>0;
const safe=u=>({user_id:u.user_id,email:u.email,role_id:u.role_id,client_id:u.client_id,is_blocked:u.is_blocked});
const parse=value=>typeof value==='string' && /^[1-9]\d*$/.test(value) && valid(Number(value)) ? Number(value) : null;

// Isolated factory; deliberately never mounted from index.js.
function createGlobalUserRouter({tokenService,User,Profile,loadRoles,clientExists,auditAction,recordDecision,hashPassword}) {
  if(!tokenService || !User || typeof loadRoles!=='function' || typeof clientExists!=='function') throw new TypeError('Missing dependencies');
  const router=express.Router(), service=createUserCore(User,hashPassword ? {hashPassword} : undefined);
  router.use(createAuthenticationMiddleware({tokenService,loadUser: id=>User.findByPk(id)}));
  router.use(async(req,res,next)=>{
    try {
      const actor=await User.findByPk(req.user.id),roles=await loadRoles();
      if(!actor || actor.user_id!==req.user.id || actor.is_blocked!==false || !Array.isArray(roles))return res.sendStatus(403);
      const global=roles.filter(r=>r.name==='superadmin');
      if(global.length!==1 || !valid(global[0].role_id))return res.sendStatus(403);
      const authorize=createAuthorizer({roles:{superadmin:global[0].role_id},permissions:{superadmin:['users.manage']}});
      if(!authorize({actor,operation:'users.manage',scope:{type:'global'}}).allowed)return res.sendStatus(403);
      res.locals.roleRows=roles;
      res.locals.actorId=actor.user_id;
      res.locals.actorRole=actor.role_id;
      return next();
    }catch(_){return res.sendStatus(503);}
  });
  const approvedRole=(roles,id)=>{const matches=roles.filter(r=>r.role_id===id && ['student','admin','useradmin'].includes(r.name));return valid(id) && matches.length===1 && roles.filter(r=>r.role_id===id).length===1 && roles.filter(r=>r.name===matches[0].name).length===1;};
  const knownRole=(roles,id)=>{const matches=roles.filter(r=>r.role_id===id && ['student','admin','useradmin','superadmin'].includes(r.name));return valid(id) && matches.length===1 && roles.filter(r=>r.role_id===id).length===1 && roles.filter(r=>r.name===matches[0].name).length===1;};
  const input=(body,keys)=>body && typeof body==='object' && !Array.isArray(body) && Object.keys(body).length>0 && Object.keys(body).every(k=>keys.includes(k));
  async function checkActorAndRoles(res,transaction) {
    const options={transaction,lock:transaction?.LOCK?.UPDATE};
    const actor=await User.findByPk(res.locals.actorId,options),roles=await loadRoles(options);
    if(!actor||actor.user_id!==res.locals.actorId||actor.is_blocked!==false||actor.role_id!==res.locals.actorRole||!Array.isArray(roles))throw new Error('Access revoked');
    const global=roles.filter(role=>role.name==='superadmin');
    if(global.length!==1||global[0].role_id!==actor.role_id||roles.filter(role=>role.role_id===actor.role_id).length!==1)throw new Error('Global role changed');
    return roles;
  }
  async function denied(res,operation,resourceId,clientId) {
    if(typeof recordDecision!=='function')return res.sendStatus(503);
    try {
      await recordDecision({actor_id:res.locals.actorId,operation,resource_type:'user',resource_id:resourceId,client_id:clientId,result:'denied'});
      return res.sendStatus(403);
    } catch (_) {return res.sendStatus(503);}
  }
  if(Profile) {
    if(typeof Profile.findOne!=='function'||typeof Profile.update!=='function')throw new TypeError('Invalid profile model');
    router.get('/:id/profile',async(req,res)=>{try{
      const id=parse(req.params.id);if(!id)return res.sendStatus(400);const target=await User.findByPk(id);if(!target)return res.sendStatus(404);
      if(!knownRole(res.locals.roleRows,target.role_id)||(target.client_id!==null&&!valid(target.client_id)))return res.sendStatus(403);
      const profile=await Profile.findOne({where:{user_id:id},attributes:['first_name','last_name']});
      return profile?res.json({first_name:profile.first_name??null,last_name:profile.last_name??null}):res.sendStatus(404);
    }catch(_){return res.sendStatus(503);}});
    router.put('/:id/profile',async(req,res)=>{try{
      const id=parse(req.params.id),body=req.body;if(!id||!input(body,['first_name','last_name'])||Object.values(body).some(value=>typeof value!=='string'||!value.trim()||value.length>100))return res.sendStatus(400);
      const target=await User.findByPk(id);if(!target)return res.sendStatus(404);
      if(!knownRole(res.locals.roleRows,target.role_id)||(target.client_id!==null&&!valid(target.client_id)))return res.sendStatus(403);
      if(typeof auditAction!=='function')return res.sendStatus(503);
      await auditAction({actor_id:res.locals.actorId,operation:'users.profile',resource_type:'user',resource_id:id,client_id:target.client_id,result:'success'},async transaction=>{
        const currentRoles=await checkActorAndRoles(res,transaction),options={transaction,lock:transaction?.LOCK?.UPDATE},current=await User.findByPk(id,options);
        if(!current||current.role_id!==target.role_id||current.client_id!==target.client_id||!knownRole(currentRoles,current.role_id)||(current.client_id!==null&&!await clientExists(current.client_id,options)))throw Error('Target changed');
        const profile=await Profile.findOne({where:{user_id:id},...options});if(!profile){const error=Error('Missing profile');error.code='PROFILE_NOT_FOUND';throw error;}
        const values=Object.fromEntries(Object.entries(body).map(([key,value])=>[key,value.trim()]));
        const result=await Profile.update(values,{where:{user_id:id},transaction});if(result[0]!==1)throw Error('Ambiguous profile');
      });return res.json({ok:true});
    }catch(error){return res.sendStatus(error.code==='PROFILE_NOT_FOUND'?404:503);}});
  }
  router.get('/',async(req,res)=>{try{const clientId=req.query.client_id===undefined?undefined:parse(req.query.client_id);const roleId=req.query.role_id===undefined?undefined:parse(req.query.role_id);if((req.query.client_id!==undefined&&!clientId)||(req.query.role_id!==undefined&&!roleId))return res.sendStatus(400);if(roleId && res.locals.roleRows.filter(r=>r.role_id===roleId && ['student','admin','useradmin','superadmin'].includes(r.name)).length!==1)return res.sendStatus(400);const users=await service.listUsers(clientId,roleId);return res.json(users.map(safe));}catch(_){return res.sendStatus(503);}});
  router.get('/:id',async(req,res)=>{try{const id=parse(req.params.id);if(!id)return res.sendStatus(400);const user=await service.getUserById(id);return user?res.json(safe(user)):res.sendStatus(404);}catch(_){return res.sendStatus(503);}});
  router.post('/',async(req,res)=>{try{const b=req.body;if(!input(b,['email','password','role_id','client_id'])||typeof b.email!=='string'||!b.email.trim()||typeof b.password!=='string'||b.password.length<6||Buffer.byteLength(b.password,'utf8')>72||!valid(b.client_id))return res.sendStatus(400);if(!approvedRole(res.locals.roleRows,b.role_id))return denied(res,'users.create',null,b.client_id);if(!await clientExists(b.client_id))return res.sendStatus(404);if(typeof auditAction!=='function')return res.sendStatus(503);const result=await auditAction({actor_id:res.locals.actorId,operation:'users.create',resource_type:'user',client_id:b.client_id,result:'success'},async transaction=>{const currentRoles=await checkActorAndRoles(res,transaction);if(!approvedRole(currentRoles,b.role_id)||!await clientExists(b.client_id,{transaction,lock:transaction?.LOCK?.UPDATE}))throw new Error('Target changed');const user=await service.createUser({email:b.email.trim(),password:b.password,role_id:b.role_id,client_id:b.client_id},{transaction});return {resource_id:user.user_id,client_id:user.client_id,user};});return res.status(201).json(safe(result.user));}catch(_){return res.sendStatus(503);}});
  async function update(req,res,action){try{const id=parse(req.params.id);if(!id)return res.sendStatus(400);const target=await service.getUserById(id);if(!target)return res.sendStatus(404);if(!approvedRole(res.locals.roleRows,target.role_id))return denied(res,action==='role'?'users.role':action==='block'?'users.block':'users.update',id,target.client_id??null);if(!valid(target.client_id))return res.sendStatus(403);let data;
    if(action==='profile'){if(!input(req.body,['email'])||typeof req.body.email!=='string'||!req.body.email.trim())return res.sendStatus(400);data={email:req.body.email.trim()};}
    if(action==='block'){if(!input(req.body,['is_blocked'])||typeof req.body.is_blocked!=='boolean')return res.sendStatus(400);data={is_blocked:req.body.is_blocked};}
    if(action==='role'){if(!input(req.body,['role_id'])||!approvedRole(res.locals.roleRows,req.body.role_id))return denied(res,'users.role',id,target.client_id??null);data={role_id:req.body.role_id};}
    if(typeof auditAction!=='function')return res.sendStatus(503);
    const operation=action==='block'?(data.is_blocked?'users.block':'users.unblock'):action==='role'?'users.role':'users.update';
    await auditAction({actor_id:res.locals.actorId,operation,resource_type:'user',resource_id:id,client_id:target.client_id,result:'success'},async transaction=>{const currentRoles=await checkActorAndRoles(res,transaction);if(!approvedRole(currentRoles,target.role_id)||(action==='role'&&!approvedRole(currentRoles,data.role_id)))throw new Error('Target role changed');const result=await service.updateUser(id,data,{transaction,expectedRole:target.role_id,expectedClient:target.client_id});if(result[0]!==1)throw new Error('User changed or missing');});return res.json({ok:true});
  }catch(_){return res.sendStatus(503);}}
  router.patch('/:id',(req,res)=>update(req,res,'profile'));
  router.put('/:id/block',(req,res)=>update(req,res,'block'));
  router.put('/:id/role',(req,res)=>update(req,res,'role'));
  return router;
}
module.exports={createGlobalUserRouter};
