'use strict';

// Definition only; no sync, migrations or connection is performed here.
function defineAuditModel(sequelize, DataTypes) {
  return sequelize.define('AdministrativeAudit', {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true, allowNull: false },
    actor_id: { type: DataTypes.BIGINT, allowNull: true },
    operator_id: { type: DataTypes.STRING(160), allowNull: true },
    operation: { type: DataTypes.STRING(100), allowNull: false },
    resource_type: { type: DataTypes.STRING(100), allowNull: false },
    resource_id: { type: DataTypes.BIGINT, allowNull: true },
    client_id: { type: DataTypes.BIGINT, allowNull: true },
    result: { type: DataTypes.STRING(16), allowNull: false },
    occurred_at: { type: DataTypes.DATE, allowNull: false },
  }, { tableName:'administrative_audit', timestamps:false, validate: {
    exactlyOneActor() {
      const account = this.actor_id !== null && this.actor_id !== undefined;
      const operator = typeof this.operator_id === 'string' && this.operator_id.trim().length > 0;
      if (account === operator) throw new Error('Exactly one audit actor is required');
    },
  } });
}

function createAuditedAction({sequelize,Audit}) {
  if(!sequelize || typeof sequelize.transaction!=='function' || !Audit || typeof Audit.create!=='function')throw new TypeError('Audit dependencies required');
  return async (metadata,action)=>{
    const keys=['actor_id','operation','resource_type','resource_id','client_id','result'];
    if(!metadata || typeof metadata!=='object' || Object.keys(metadata).some(k=>!keys.includes(k)) ||
       !Number.isSafeInteger(metadata.actor_id) || metadata.actor_id<=0 || !(metadata.resource_id===undefined || (Number.isSafeInteger(metadata.resource_id) && metadata.resource_id>0)) ||
       !(metadata.client_id===null || (Number.isSafeInteger(metadata.client_id)&&metadata.client_id>0)) ||
       !/^[a-z]+(?:\.[a-z]+)+$/.test(metadata.operation||'') || !/^[a-z_]+$/.test(metadata.resource_type||'') || metadata.result!=='success' || typeof action!=='function')throw new TypeError('Invalid audit metadata');
    return sequelize.transaction(async transaction=>{
      const result=await action(transaction);
      const resourceId=metadata.resource_id ?? result?.resource_id;
      if(!Number.isSafeInteger(resourceId) || resourceId<=0)throw new Error('Missing affected resource');
      const clientId=metadata.client_id ?? result?.client_id ?? null;
      if(clientId!==null && (!Number.isSafeInteger(clientId) || clientId<=0))throw new Error('Invalid affected client');
      await Audit.create({...metadata,resource_id:resourceId,client_id:clientId,occurred_at:new Date()},{transaction});
      return result;
    });
  };
}
function createAuditDecisionRecorder({sequelize,Audit}) {
  if(!sequelize || typeof sequelize.transaction!=='function' || !Audit || typeof Audit.create!=='function')throw new TypeError('Audit dependencies required');
  return async metadata=>{
    const keys=['actor_id','operation','resource_type','resource_id','client_id','result'];
    const optionalId=value=>value===null || (Number.isSafeInteger(value)&&value>0);
    if(!metadata || typeof metadata!=='object' || Object.keys(metadata).some(k=>!keys.includes(k)) ||
       !Number.isSafeInteger(metadata.actor_id) || metadata.actor_id<=0 || !optionalId(metadata.resource_id) || !optionalId(metadata.client_id) ||
       !/^[a-z]+(?:\.[a-z]+)+$/.test(metadata.operation||'') || !/^[a-z_]+$/.test(metadata.resource_type||'') || !['denied','failure'].includes(metadata.result))throw new TypeError('Invalid audit metadata');
    return sequelize.transaction(transaction=>Audit.create({...metadata,occurred_at:new Date()},{transaction}));
  };
}
module.exports={defineAuditModel,createAuditedAction,createAuditDecisionRecorder};
