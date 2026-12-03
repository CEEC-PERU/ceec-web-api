'use strict';

// Preparation only; not wired to a runner. Requires schema review, backup,
// an explicitly authorized target and real transactional/uniqueness tests.
module.exports={
  async up(queryInterface){
    const sequelize=queryInterface.sequelize;
    if(!sequelize || typeof sequelize.getDialect!=='function' || sequelize.getDialect()!=='postgres')throw new Error('PostgreSQL required');
    await sequelize.transaction({isolationLevel:'SERIALIZABLE'},async transaction=>{
      await sequelize.query('SELECT pg_advisory_xact_lock(:lockKey)',{replacements:{lockKey:1296190530},transaction});
      const [rows]=await sequelize.query('SELECT role_id, name FROM roles WHERE lower(name) = :name FOR UPDATE',{replacements:{name:'superadmin'},transaction});
      if(!Array.isArray(rows) || rows.length>1 || (rows.length===1 && (rows[0].name!=='superadmin' || !Number.isSafeInteger(rows[0].role_id) || rows[0].role_id<=0)))throw new Error('Ambiguous superadmin role catalog');
      if(rows.length===0)await queryInterface.bulkInsert('roles',[{name:'superadmin',description:'Global administrator'}],{transaction});
    });
  },
  async down(){throw new Error('Role assignments and history must be preserved; disable access instead');},
};
