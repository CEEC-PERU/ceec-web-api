'use strict';

// Preparation only: runExclusive must provide a durable, serialized transaction
// that rolls back both account and audit on failure. No real adapter is included.
function createBootstrap({verifyOperator,runExclusive,hashPassword=(password)=>require('bcrypt').hash(password,10)}) {
  if(typeof verifyOperator!=='function'||typeof runExclusive!=='function'||typeof hashPassword!=='function')throw new TypeError('Trusted bootstrap dependencies required');
  return async function bootstrap({proof,email,password}) {
    const operator=await verifyOperator(proof);
    if(!operator || typeof operator.id!=='string' || !operator.id.trim() || operator.id.length>160)throw new Error('Unauthorized');
    if(typeof email!=='string'||!email.trim()||typeof password!=='string'||password.length<12||Buffer.byteLength(password)>72)throw new Error('Invalid credentials');
    const hash=await hashPassword(password);
    return runExclusive(async tx=>{
      const roles=await tx.findRoles(),matches=roles.filter(r=>r.name==='superadmin');
      if(matches.length!==1||!Number.isSafeInteger(matches[0].role_id)||matches[0].role_id<=0)throw new Error('Invalid role');
      if(await tx.findSuperadmin() || await tx.findByEmail(email.trim()))throw new Error('Already exists');
      const user=await tx.createUser({email:email.trim(),password:hash,role_id:matches[0].role_id,is_blocked:false});
      if(!user || !Number.isSafeInteger(user.user_id) || user.user_id<=0)throw new Error('Creation failed');
      await tx.appendAudit({actor_id:null,operator_id:operator.id,operation:'bootstrap.superadmin',resource_type:'user',resource_id:user.user_id,client_id:null,result:'success',occurred_at:new Date()});
      return {user_id:user.user_id};
    });
  };
}
module.exports={createBootstrap};
