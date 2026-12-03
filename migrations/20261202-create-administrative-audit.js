'use strict';

// Preparation only. No migration runner invokes this file yet. Execution must
// be separately authorized against a verified target after schema review.
module.exports = {
  async up(queryInterface, DataTypes) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.createTable('administrative_audit', {
      id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true, allowNull: false },
      actor_id: { type: DataTypes.BIGINT, allowNull: true },
      operator_id: { type: DataTypes.STRING(160), allowNull: true },
      operation: { type: DataTypes.STRING(100), allowNull: false },
      resource_type: { type: DataTypes.STRING(100), allowNull: false },
      resource_id: { type: DataTypes.BIGINT, allowNull: true },
      client_id: { type: DataTypes.BIGINT, allowNull: true },
      result: { type: DataTypes.STRING(16), allowNull: false },
      occurred_at: { type: DataTypes.DATE, allowNull: false },
      }, {transaction});
      const {or,ne} = DataTypes.Op;
      await queryInterface.addConstraint('administrative_audit', {
        fields:['actor_id','operator_id'],
        type:'check',
        name:'administrative_audit_one_actor',
        where:{[or]:[
          {actor_id:{[ne]:null},operator_id:null},
          {actor_id:null,operator_id:{[ne]:null}},
        ]},
        transaction,
      });
      await queryInterface.addConstraint('administrative_audit', {
        fields:['result'],type:'check',name:'administrative_audit_result',
        where:{result:{[DataTypes.Op.in]:['success','denied','failure']}},transaction,
      });
      await queryInterface.addConstraint('administrative_audit', {
        fields:['result','resource_id'],type:'check',name:'administrative_audit_success_resource',
        where:{[or]:[{result:{[ne]:'success'}},{resource_id:{[ne]:null}}]},transaction,
      });
    });
  },
  async down() {
    throw new Error('Audit records must be preserved; disable writes rather than dropping this table');
  },
};
