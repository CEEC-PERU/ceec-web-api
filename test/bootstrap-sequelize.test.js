'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createPostgresBootstrapRunner}=require('../src/authorization/bootstrap-sequelize');

test('bootstrap adapter serializes work and uses one transaction for user and audit',async()=>{
  let sequence=[],locked=false;
  const transaction={LOCK:{UPDATE:'UPDATE'}};
  const sequelize={getDialect:()=> 'postgres',transaction:async(options,fn)=>{assert.equal(options.isolationLevel,'SERIALIZABLE');return fn(transaction);},query:async(_sql,options)=>{assert.equal(options.transaction,transaction);locked=true;sequence.push('lock');}};
  const Role={findAll:async options=>{assert.equal(options.transaction,transaction);assert.equal(locked,true);sequence.push('roles');return [{name:'superadmin',role_id:37}];}};
  const User={findOne:async options=>{assert.equal(options.transaction,transaction);return null;},create:async(data,options)=>{assert.equal(options.transaction,transaction);sequence.push('create');return {...data,user_id:7};}};
  const Audit={create:async(_data,options)=>{assert.equal(options.transaction,transaction);sequence.push('audit');}};
  const run=createPostgresBootstrapRunner({sequelize,Role,User,Audit,enabled:true});
  const result=await run(async tx=>{await tx.findRoles();await tx.findSuperadmin();const user=await tx.createUser({email:'synthetic@example.test'});await tx.appendAudit({resource_id:user.user_id});return user.user_id;});
  assert.equal(result,7);assert.deepEqual(sequence,['lock','roles','create','audit']);
  assert.throws(()=>createPostgresBootstrapRunner({sequelize,Role,User,Audit}),/disabled/i);
  assert.throws(()=>createPostgresBootstrapRunner({sequelize:{...sequelize,getDialect:()=> 'mysql'},Role,User,Audit,enabled:true}));
});

test('bootstrap checks email case insensitively without treating wildcards as patterns',async()=>{
  const transaction={LOCK:{UPDATE:'UPDATE'}};
  let observed;
  const sequelize={getDialect:()=> 'postgres',transaction:async(_options,fn)=>fn(transaction),query:async()=>{}};
  const User={findOne:async options=>{observed=options;return null;}};
  const run=createPostgresBootstrapRunner({sequelize,Role:{},User,Audit:{},enabled:true});
  await run(tx=>tx.findByEmail('Mixed_%@Example.test'));
  assert.equal(observed.transaction,transaction);
  assert.equal(observed.where.attribute.fn,'lower');
  assert.equal(observed.where.attribute.args[0].col,'email');
  assert.equal(observed.where.logic.fn,'lower');
  assert.equal(observed.where.logic.args[0],'Mixed_%@Example.test');
});
