'use strict';

// Explicit opt-in only. The audit adapter uses the existing table without
// registering a new model in sequelize.sync() at application startup.
function mountSuperAdmin({app,enabled,createRouter,dependencies}) {
  if(enabled===undefined || enabled==='false' || enabled==='')return false;
  if(enabled!=='true')throw new Error('SUPERADMIN_ENABLED must be true or false');
  if(!app || typeof app.use!=='function' || typeof createRouter!=='function' || !dependencies)throw new TypeError('Missing superadmin dependencies');
  app.use('/api/superadmin',createRouter(dependencies));
  return true;
}
function createAuditAdapter(sequelize) {
  if(!sequelize || typeof sequelize.getQueryInterface!=='function')throw new TypeError('Missing Sequelize audit dependency');
  return {sequelize,create:(event,options)=>sequelize.getQueryInterface().bulkInsert('administrative_audit',[event],options)};
}
module.exports={mountSuperAdmin,createAuditAdapter};
