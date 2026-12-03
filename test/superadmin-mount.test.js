'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {mountSuperAdmin,createAuditAdapter}=require('../src/routes/superadmin/mount');
test('global router requires explicit opt-in and invalid configuration fails closed',()=>{
 const calls=[],app={use:(...args)=>calls.push(args)},deps={value:1};let constructions=0;
 const createRouter=value=>{constructions++;assert.equal(value,deps);return 'router';};
 assert.equal(mountSuperAdmin({app,createRouter,dependencies:deps}),false);
 assert.equal(mountSuperAdmin({app,enabled:'false',createRouter,dependencies:deps}),false);
 assert.equal(constructions,0);assert.throws(()=>mountSuperAdmin({app,enabled:'yes',createRouter,dependencies:deps}));
 assert.equal(mountSuperAdmin({app,enabled:'true',createRouter,dependencies:deps}),true);
 assert.deepEqual(calls,[['/api/superadmin','router']]);assert.equal(constructions,1);
});
test('audit insertion uses the caller transaction and does not register a model',async()=>{
 const transaction={},event={operation:'clients.create'};let observed;
 const sequelize={getQueryInterface:()=>({bulkInsert:async(...args)=>{observed=args;}})};
 await createAuditAdapter(sequelize).create(event,{transaction});
 assert.equal(observed[0],'administrative_audit');assert.equal(observed[1][0],event);assert.equal(observed[2].transaction,transaction);
});
