'use strict';
const { createAuthorizer } = require('./authorize');
const names = ['student','admin','useradmin','superadmin'];
const targets = {student:[],useradmin:['student'],admin:['student','useradmin'],superadmin:['student','useradmin','admin']};
const valid = n => Number.isSafeInteger(n) && n > 0;
const fields = ['first_name','last_name','document_id','document_number','phone','profile_picture'];

function createProfileGuard({ action, loadUser, loadRoles, loadProfile }) {
  if (!['readUser','readProfile','writeUser'].includes(action) || [loadUser,loadRoles,loadProfile].some(f=>typeof f!=='function')) throw new TypeError('Invalid profile guard');
  return async (req,res,next) => {
    try {
      if (!valid(req.user?.id)) return res.sendStatus(401);
      const actor=await loadUser(req.user.id);
      if (!actor || actor.user_id!==req.user.id || actor.is_blocked!==false) return res.sendStatus(403);
      const rows=await loadRoles(); if (!Array.isArray(rows)) return res.sendStatus(503);
      const roles={}; for (const row of rows) if (names.includes(row.name)) { if (Object.hasOwn(roles,row.name) || !valid(row.role_id)) return res.sendStatus(503); roles[row.name]=row.role_id; }
      const actorRole=names.find(n=>roles[n]===actor.role_id); if(!actorRole) return res.sendStatus(403);
      let targetId;
      if(action==='readProfile') { const value=req.params.profileId; if(!/^[1-9]\d*$/.test(value||'')) return res.sendStatus(400); const p=await loadProfile(Number(value)); if(!p)return res.sendStatus(404); targetId=p.user_id; }
      else { const value=action==='readUser'?req.params.userId:req.params.user_id; if(!/^[1-9]\d*$/.test(value||''))return res.sendStatus(400); targetId=Number(value); }
      if(!valid(targetId)) return res.sendStatus(400);
      const target=await loadUser(targetId); if(!target || target.user_id!==targetId)return res.sendStatus(404);
      const targetRole=names.find(n=>roles[n]===target.role_id);
      if(target.user_id!==actor.user_id && !targets[actorRole].includes(targetRole))return res.sendStatus(403);
      if(action==='writeUser' && (!req.body || Array.isArray(req.body) || typeof req.body!=='object' || !Object.keys(req.body).length || Object.keys(req.body).some(k=>!fields.includes(k)))) return res.sendStatus(403);
      const permissions=Object.fromEntries(Object.keys(roles).map(name=>[name,['profiles.access']]));
      const authorize=createAuthorizer({roles,permissions});
      const globalSelf=actorRole==='superadmin' && actor.user_id===target.user_id && target.client_id==null;
      const scope=globalSelf?{type:'global'}:{type:'client',clientId:target.client_id};
      if(!authorize({actor,operation:'profiles.access',scope,resourceClientId:globalSelf?undefined:target.client_id}).allowed) return res.sendStatus(403);
      return next();
    } catch (_) { return res.sendStatus(503); }
  };
}
module.exports={createProfileGuard};
