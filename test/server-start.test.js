'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {EventEmitter}=require('node:events');
const {startServer}=require('../src/config/server-start');
test('database failure prevents listening and success announcement',async()=>{
 let listened=0,announced=0;const server=new EventEmitter();server.listen=()=>{listened++;};
 await assert.rejects(startServer({authenticateDatabase:async()=>{throw Error('synthetic database unavailable');},server,port:4100,announce:()=>announced++}));
 assert.equal(listened,0);assert.equal(announced,0);
});
test('server listens only after database validation and announces only after listening',async()=>{
 const order=[],server=new EventEmitter();server.listen=(_port,cb)=>{order.push('listen');cb();};
 await startServer({authenticateDatabase:async()=>{order.push('database');},server,port:4100,announce:()=>order.push('ready')});
 assert.deepEqual(order,['database','listen','ready']);
});
test('listen failure is propagated without a readiness announcement',async()=>{
 let announced=0;const server=new EventEmitter();server.listen=()=>server.emit('error',Error('port unavailable'));
 await assert.rejects(startServer({authenticateDatabase:async()=>{},server,port:4100,announce:()=>announced++}));assert.equal(announced,0);
});
