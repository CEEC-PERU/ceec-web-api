'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');const express=require('express');
const {createTokenService}=require('../src/authorization/token-service');
const {createGlobalEvaluationRouter,createGlobalPrequizRouter,createGlobalQuizRouter}=require('../src/routes/courses/globalEvaluationRoutes');

test('global evaluation metadata excludes answers and denies tenant filtering and writes',async t=>{
  const tokenService=createTokenService({secret:randomBytes(32)}),deps={tokenService,loadUser:async()=>({user_id:7,role_id:37,client_id:null,is_blocked:false}),loadRoles:async()=>[{name:'superadmin',role_id:37}]};
  const evaluations={getAllEvaluations:async()=>[{evaluation_id:1,module_id:2,name:'Synthetic'}],getEvaluationById:async()=>null};
  const prequizzes={getAllPreQuizzes:async()=>[{prequizz_id:3,course_id:1,correct_answer:'hidden'}],getPreQuizzById:async()=>null};
  const quizzes={getAllQuizzes:async()=>[{quizz_id:4,evaluation_id:1,correct_answer:'hidden'}],getQuizzById:async()=>null};
  const app=express();app.use('/evaluations',createGlobalEvaluationRouter({...deps,service:evaluations}));app.use('/prequizzes',createGlobalPrequizRouter({...deps,service:prequizzes}));app.use('/quizzes',createGlobalQuizRouter({...deps,service:quizzes}));
  const server=app.listen(0,'127.0.0.1');await new Promise((r,j)=>{server.once('listening',r);server.once('error',j)});t.after(()=>new Promise(r=>server.close(r)));
  const base=`http://127.0.0.1:${server.address().port}`,headers={authorization:tokenService.sign({id:7,role:37})};
  for(const path of ['/prequizzes','/quizzes']){const response=await fetch(base+path,{headers});assert.equal(response.status,200);assert.equal((await response.json())[0].correct_answer,undefined);}
  assert.equal((await fetch(base+'/evaluations?client_id=1',{headers})).status,400);
  assert.equal((await fetch(base+'/evaluations',{method:'POST',headers})).status,404);
});
