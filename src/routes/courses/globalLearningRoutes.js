'use strict';
const {createGlobalReadRouter}=require('../../authorization/global-read-router');

// Unmounted global reads. Shared ownership and all mutations remain disabled.
function createGlobalCourseRouter({service,...deps}) {
  return createGlobalReadRouter({...deps,operation:'courses.read',idField:'course_id',fields:['course_id','name','description','is_active','is_finish','limit_date','created_at','updated_at'],getAll:()=>service.getAllCourses(),getById:id=>service.getCourseById(id)});
}
function createGlobalModuleRouter({service,...deps}) {
  return createGlobalReadRouter({...deps,operation:'modules.read',idField:'module_id',fields:['module_id','course_id','name','is_active','is_finish','order'],getAll:()=>service.getAllModules(),getById:id=>service.getModuleById(id)});
}
function createGlobalFlashcardRouter({service,...deps}) {
  return createGlobalReadRouter({...deps,operation:'flashcards.read',idField:'flashcard_id',fields:['flashcard_id','module_id','quizztype_id','indication'],getAll:()=>service.getAllFlashCards(),getById:id=>service.getFlashCardById(id)});
}
module.exports={createGlobalCourseRouter,createGlobalModuleRouter,createGlobalFlashcardRouter};
