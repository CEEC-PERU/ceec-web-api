'use strict';
const {where,fn,col}=require('sequelize');

// Not mounted or enabled by the app. Advisory locking serializes callers of
// this exact procedure only; independent writes still require DB constraints.
// Pair with createBootstrap and a separately trusted operator verifier.
function createPostgresBootstrapRunner({sequelize,Role,User,Audit,enabled=false}) {
  if(enabled!==true) throw new Error('Bootstrap adapter is disabled');
  if(!sequelize || typeof sequelize.getDialect!=='function' || sequelize.getDialect()!=='postgres' ||
     typeof sequelize.transaction!=='function' || typeof sequelize.query!=='function' || !Role || !User || !Audit)throw new TypeError('Invalid bootstrap dependencies');
  return async function runExclusive(work) {
    if(typeof work!=='function')throw new TypeError('Bootstrap work required');
    return sequelize.transaction({isolationLevel:'SERIALIZABLE'},async transaction=>{
      await sequelize.query('SELECT pg_advisory_xact_lock(:lockKey)',{replacements:{lockKey:1296190530},transaction});
      let roleRows;
      const options={transaction,lock:transaction.LOCK?.UPDATE};
      const tx={
        findRoles:async()=>{roleRows=await Role.findAll({...options,attributes:['role_id','name']});return roleRows;},
        findSuperadmin:async()=>{
          if(!Array.isArray(roleRows))throw new Error('Resolve roles first');
          const matches=roleRows.filter(role=>role.name==='superadmin');
          if(matches.length!==1 || !Number.isSafeInteger(matches[0].role_id) || matches[0].role_id<=0)throw new Error('Invalid role');
          return User.findOne({...options,where:{role_id:matches[0].role_id}});
        },
        // Equality, not ILIKE: an email containing % or _ must not become a pattern.
        findByEmail:email=>User.findOne({...options,where:where(fn('lower',col('email')),fn('lower',email))}),
        createUser:data=>User.create(data,{transaction}),
        appendAudit:event=>Audit.create(event,{transaction}),
      };
      return work(tx);
    });
  };
}
module.exports={createPostgresBootstrapRunner};
