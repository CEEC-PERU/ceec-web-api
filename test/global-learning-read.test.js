'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');
const {createGlobalCourseRouter,createGlobalModuleRouter,createGlobalFlashcardRouter}=require('../src/routes/courses/globalLearningRoutes');

test('global course and module reads use allowlisted fields and reject local actors',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)});let role=37;
  const deps={tokenService,loadUser:async()=>({user_id:7,role_id:role,client_id:null,is_blocked:false}),loadRoles:async()=>[{name:'superadmin',role_id:37}]};
  const courses={getAllCourses:async()=>[{course_id:1,name:'Course',secret:'hidden'}],getCourseById:async id=>id===1?{course_id:1,name:'Course',secret:'hidden'}:null};
  const modules={getAllModules:async()=>[{module_id:2,course_id:1,name:'Module',ppt_url:'hidden'}],getModuleById:async id=>id===2?{module_id:2,course_id:1,name:'Module',ppt_url:'hidden'}:null};
  const flashcards={getAllFlashCards:async()=>[{flashcard_id:4,module_id:2,indication:'Synthetic',correct_answer:['hidden']}],getFlashCardById:async id=>id===4?{flashcard_id:4,module_id:2,correct_answer:['hidden']}:null};
  const app=express();app.use('/courses',createGlobalCourseRouter({...deps,service:courses}));app.use('/modules',createGlobalModuleRouter({...deps,service:modules}));app.use('/flashcards',createGlobalFlashcardRouter({...deps,service:flashcards}));const server=app.listen(0,'127.0.0.1');await new Promise((r,j)=>{server.once('listening',r);server.once('error',j)});t.after(()=>new Promise(r=>server.close(r)));
  const base=`http://127.0.0.1:${server.address().port}`,headers={authorization:tokenService.sign({id:7,role:37})};
  let response=await fetch(base+'/courses',{headers});assert.equal(response.status,200);assert.equal((await response.json())[0].secret,undefined);
  response=await fetch(base+'/modules/2',{headers});assert.equal(response.status,200);assert.equal((await response.json()).ppt_url,undefined);
  response=await fetch(base+'/flashcards/4',{headers});assert.equal(response.status,200);assert.equal((await response.json()).correct_answer,undefined);
  assert.equal((await fetch(base+'/modules/999',{headers})).status,404);assert.equal((await fetch(base+'/courses?client_id=1',{headers})).status,400);
  assert.equal((await fetch(base+'/courses',{method:'POST',headers})).status,404);
  role=2;assert.equal((await fetch(base+'/courses',{headers})).status,403);
});

test('global course metadata includes timestamps without exposing media URLs',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)});
  const item={course_id:9,name:'Course',created_at:'2026-01-01T00:00:00.000Z',updated_at:'2026-01-02T00:00:00.000Z',image:'private',logo:'private'};
  const deps={tokenService,loadUser:async()=>({user_id:7,role_id:37,client_id:null,is_blocked:false}),loadRoles:async()=>[{name:'superadmin',role_id:37}],service:{getAllCourses:async()=>[item],getCourseById:async()=>item}};
  const app=express();app.use('/courses',createGlobalCourseRouter(deps));const server=app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}`,headers={authorization:tokenService.sign({id:7,role:37})};
  for(const suffix of ['','/9']){const response=await fetch(base+'/courses'+suffix,{headers});assert.equal(response.status,200);const data=await response.json(),course=Array.isArray(data)?data[0]:data;assert.equal(course.created_at,item.created_at);assert.equal(course.updated_at,item.updated_at);assert.equal(course.image,undefined);assert.equal(course.logo,undefined)}
});
