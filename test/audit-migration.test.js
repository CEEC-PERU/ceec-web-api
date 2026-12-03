'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const migration=require('../migrations/20261202-create-administrative-audit');
const {defineAuditModel}=require('../src/authorization/audit');

test('audit migration describes an additive table and refuses destructive rollback',async()=>{
  let creation;const constraints=[];const transaction={synthetic:true};const queryInterface={sequelize:{transaction:async fn=>fn(transaction)},createTable:async(...args)=>{creation=args;},addConstraint:async(...args)=>{constraints.push(args);}};
  const DataTypes={BIGINT:'bigint',DATE:'date',STRING:n=>`varchar(${n})`,Op:{or:Symbol('or'),ne:Symbol('ne'),in:Symbol('in')}};
  await migration.up(queryInterface,DataTypes);
  assert.equal(creation[0],'administrative_audit');
  assert.equal(creation[2].transaction,transaction);assert.equal(constraints.length,3);assert.equal(constraints.every(c=>c[1].transaction===transaction),true);
  for(const name of ['actor_id','operator_id','operation','resource_type','resource_id','client_id','result','occurred_at'])assert.ok(creation[1][name]);
  let modelFields;defineAuditModel({define:(_name,fields)=>{modelFields=fields;}},DataTypes);
  for(const field of Object.keys(modelFields)){
    assert.equal(creation[1][field].type,modelFields[field].type);
    assert.equal(creation[1][field].allowNull,modelFields[field].allowNull);
  }
  await assert.rejects(migration.down(queryInterface),/preserved/i);
});

test('PostgreSQL dialect can generate the actor constraint without executing SQL',async()=>{
  const Sequelize=require('sequelize');
  const sequelize=new Sequelize.Sequelize('synthetic','synthetic','synthetic',{dialect:'postgres',dialectModule:{},logging:false});
  const constraints=[];const transaction={synthetic:true};const qi={sequelize:{transaction:async fn=>fn(transaction)},createTable:async()=>{},addConstraint:async(_table,options)=>{constraints.push(options);}};
  await migration.up(qi,Sequelize);
  const generated=sequelize.dialect.queryGenerator.addConstraintQuery('administrative_audit',{...constraints[0]});
  assert.match(generated,/CHECK/i);assert.match(generated,/actor_id/i);assert.match(generated,/operator_id/i);
  for(const constraint of constraints)assert.match(sequelize.dialect.queryGenerator.addConstraintQuery('administrative_audit',{...constraint}),/CHECK/i);
  await sequelize.close();
});
