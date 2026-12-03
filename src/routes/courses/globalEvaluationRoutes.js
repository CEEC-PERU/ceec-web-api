'use strict';
const {createGlobalReadRouter}=require('../../authorization/global-read-router');

// Unmounted global metadata only. Answers, tenant filtering and writes are not exposed.
function createGlobalEvaluationRouter({service,...deps}) {
  return createGlobalReadRouter({...deps,operation:'evaluations.read',idField:'evaluation_id',fields:['evaluation_id','module_id','name','quizz_type','is_complete'],getAll:()=>service.getAllEvaluations(),getById:id=>service.getEvaluationById(id)});
}
function createGlobalPrequizRouter({service,...deps}) {
  return createGlobalReadRouter({...deps,operation:'prequizzes.read',idField:'prequizz_id',fields:['prequizz_id','course_id'],getAll:()=>service.getAllPreQuizzes(),getById:id=>service.getPreQuizzById(id)});
}
function createGlobalQuizRouter({service,...deps}) {
  return createGlobalReadRouter({...deps,operation:'quizzes.read',idField:'quizz_id',fields:['quizz_id','evaluation_id','points'],getAll:()=>service.getAllQuizzes(),getById:id=>service.getQuizzById(id)});
}
module.exports={createGlobalEvaluationRouter,createGlobalPrequizRouter,createGlobalQuizRouter};
