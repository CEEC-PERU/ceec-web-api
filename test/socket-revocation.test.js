'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {createTokenService}=require('../src/authorization/token-service');
const {attachSocketHandlers}=require('../src/services/socketService');

test('revoked socket does not receive later active-user events',async()=>{
  const tokens=createTokenService({secret:randomBytes(32)});
  const users=new Map([[1,{user_id:1,role_id:1,is_blocked:false}],[2,{user_id:2,role_id:1,is_blocked:false}]]);
  let connect; const sockets=[];
  const io={on:(name,fn)=>{connect=fn;},to:()=>({emit:(event,data)=>sockets.filter(s=>s.joined).forEach(s=>s.emit(event,data))})};
  attachSocketHandlers(io,{tokenService:tokens,loadUser:async id=>users.get(id),createSession:async()=>{}});
  function makeSocket(id){const handlers={};const s={id,joined:false,disconnected:false,events:[],on:(key,fn)=>handlers[key]=fn,join:async()=>{s.joined=true;},leave:()=>{s.joined=false;},disconnect:()=>{s.disconnected=true;s.joined=false;},emit:(event,data)=>s.events.push({event,data}),handlers};sockets.push(s);connect(s);return s;}
  const a=makeSocket('a');await a.handlers.login({userToken:tokens.sign({id:1,role:1})});
  const count=a.events.length;users.set(1,{...users.get(1),is_blocked:true});
  const b=makeSocket('b');await b.handlers.login({userToken:tokens.sign({id:2,role:1})});
  assert.equal(a.disconnected,true);assert.equal(a.events.length,count);
  assert.deepEqual(b.events.at(-1).data,[2]);
});
