'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { createAuditedAction,createAuditDecisionRecorder,defineAuditModel }=require('../src/authorization/audit');

test('audit actor validation requires exactly one account or operator',()=>{
  let options;const sequelize={define:(_name,_fields,value)=>{options=value;return {};}};
  const types={BIGINT:'bigint',DATE:'date',STRING:n=>`varchar(${n})`};defineAuditModel(sequelize,types);
  const validate=options.validate.exactlyOneActor;
  assert.throws(()=>validate.call({}));assert.throws(()=>validate.call({actor_id:1,operator_id:'operator'}));
  assert.doesNotThrow(()=>validate.call({actor_id:1,operator_id:null}));
  assert.doesNotThrow(()=>validate.call({actor_id:null,operator_id:'operator'}));
});

test('denied decisions are recorded independently without sensitive fields',async()=>{
  const stored=[];const sequelize={transaction:async fn=>{const transaction={pending:[]};const out=await fn(transaction);stored.push(...transaction.pending);return out;}};
  const Audit={create:async(event,{transaction})=>transaction.pending.push(event)};
  const record=createAuditDecisionRecorder({sequelize,Audit});
  await record({actor_id:2,operation:'users.create',resource_type:'user',resource_id:null,client_id:5,result:'denied'});
  assert.equal(stored.length,1);assert.equal(stored[0].result,'denied');
  await assert.rejects(record({actor_id:2,operation:'users.create',resource_type:'user',resource_id:null,client_id:5,result:'denied',password:'not-allowed'}));
  assert.equal(stored.length,1);
});

test('audit and action commit together and failures roll back synthetic transaction',async()=>{
  let saved=[],audit=[],failAudit=false;
  const sequelize={transaction:async fn=>{const tx={records:[],audits:[]};const result=await fn(tx);saved.push(...tx.records);audit.push(...tx.audits);return result;}};
  const Audit={create:async(event,{transaction})=>{if(failAudit)throw Error('unavailable');transaction.audits.push(event);}};
  const run=createAuditedAction({sequelize,Audit});
  const metadata={actor_id:1,operation:'client.create',resource_type:'client',resource_id:9,client_id:9,result:'success'};
  await run(metadata,async tx=>{tx.records.push({id:9});return 9;});
  assert.equal(saved.length,1);assert.equal(audit.length,1);assert.equal(audit[0].actor_id,1);
  failAudit=true;await assert.rejects(run(metadata,async tx=>{tx.records.push({id:10});}));assert.equal(saved.length,1);assert.equal(audit.length,1);
  await assert.rejects(run({...metadata,password:'secret'},async()=>{}));assert.equal(audit.length,1);
});
