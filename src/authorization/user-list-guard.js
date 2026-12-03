'use strict';
const {createAuthorizer}=require('./authorize');
const valid=n=>Number.isSafeInteger(n)&&n>0;

// Legacy list routes serve only the caller's current client, never a caller-
// supplied client ID. Global administration uses its separate unmounted router.
function createUserListGuard({loadUser,loadRoles,clientParam}) {
  if(typeof loadUser!=='function'||typeof loadRoles!=='function')throw new TypeError('Missing list dependencies');
  return async(req,res,next)=>{try{
    if(!valid(req.user?.id))return res.sendStatus(401);
    const actor=await loadUser(req.user.id), rows=await loadRoles();
    if(!actor||actor.user_id!==req.user.id||actor.is_blocked!==false||!Array.isArray(rows))return res.sendStatus(403);
    const known=['student','admin','useradmin'], roles={};
    for(const row of rows)if(known.includes(row.name)){
      if(Object.hasOwn(roles,row.name)||!valid(row.role_id)||rows.filter(other=>other.role_id===row.role_id).length!==1)return res.sendStatus(503);
      roles[row.name]=row.role_id;
    }
    if(!valid(roles.student)||!valid(roles.useradmin))return res.sendStatus(503);
    const actorName=['admin','useradmin'].find(name=>roles[name]===actor.role_id);
    if(!actorName||!valid(actor.client_id))return res.sendStatus(403);
    if(clientParam!==undefined){const value=req.params?.[clientParam];if(typeof value!=='string'||!/^[1-9]\d*$/.test(value)||Number(value)!==actor.client_id)return res.sendStatus(403);}
    const permissions=Object.fromEntries(Object.keys(roles).map(name=>[name,name==='student'?[]:['users.list']]));
    const authorize=createAuthorizer({roles,permissions});
    if(!authorize({actor,operation:'users.list',scope:{type:'client',clientId:actor.client_id},resourceClientId:actor.client_id}).allowed)return res.sendStatus(403);
    req.userListScope={clientId:actor.client_id,roleIds:known.filter(name=>valid(roles[name])).map(name=>roles[name]),studentRoleId:roles.student,useradminRoleId:roles.useradmin};
    return next();
  }catch(_){return res.sendStatus(503);}};
}
module.exports={createUserListGuard};
