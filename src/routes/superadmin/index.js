'use strict';
const express=require('express');
const {createAuditedAction,createAuditDecisionRecorder}=require('../../authorization/audit');
const {createIdentityRouter}=require('../auth/identityRoutes');
const {createGlobalClientRouter}=require('../clients/globalClientRoutes');
const {createGlobalUserRouter}=require('../users/globalUserRoutes');
const {createGlobalCampaignRouter}=require('../campaign/globalCampaignRoutes');
const {createGlobalCourseRouter,createGlobalModuleRouter,createGlobalFlashcardRouter}=require('../courses/globalLearningRoutes');
const {createGlobalEvaluationRouter,createGlobalPrequizRouter,createGlobalQuizRouter}=require('../courses/globalEvaluationRoutes');

// Requires explicit models, transaction manager, token service and trusted adapters.
function createSuperAdminRouter({tokenService,sequelize,Audit,User,Client,Role,Profile,hashPassword,services={}}) {
  if(!tokenService || !sequelize || !Audit || Audit.sequelize!==sequelize || !User || !Client || !Role || User.sequelize!==sequelize || Client.sequelize!==sequelize || Role.sequelize!==sequelize ||
     typeof User.findByPk!=='function' || typeof Client.findByPk!=='function' || typeof Role.findAll!=='function')throw new TypeError('Invalid administrative dependencies');
  if(services.campaignModel && services.campaignModel.sequelize!==sequelize)throw new TypeError('Campaign must use the administrative database');
  if(Profile && Profile.sequelize!==sequelize)throw new TypeError('Profile must use the administrative database');
  const router=express.Router();
  const loadUser=(id,options={})=>User.findByPk(id,{...options,attributes:['user_id','role_id','client_id','is_blocked']});
  const loadRoles=(options={})=>Role.findAll({...options,attributes:['role_id','name']});
  const clientExists=async(id,options={})=>Boolean(await Client.findByPk(id,{...options,attributes:['client_id']}));
  const common={tokenService,loadUser,loadRoles};
  const auditAction=createAuditedAction({sequelize,Audit});
  const recordDecision=createAuditDecisionRecorder({sequelize,Audit});
  router.use('/identity',createIdentityRouter(common));
  router.use('/clients',createGlobalClientRouter({...common,Client,auditAction}));
  router.use('/users',createGlobalUserRouter({tokenService,User,Profile,loadRoles,clientExists,auditAction,recordDecision,hashPassword}));
  if(services.campaign)router.use('/campaigns',createGlobalCampaignRouter({...common,campaignService:services.campaign,Campaign:services.campaignModel,auditAction:services.campaignModel?auditAction:undefined}));
  if(services.course)router.use('/courses',createGlobalCourseRouter({...common,service:services.course}));
  if(services.module)router.use('/modules',createGlobalModuleRouter({...common,service:services.module}));
  if(services.flashcard)router.use('/flashcards',createGlobalFlashcardRouter({...common,service:services.flashcard}));
  if(services.evaluation)router.use('/evaluations',createGlobalEvaluationRouter({...common,service:services.evaluation}));
  if(services.prequiz)router.use('/prequizzes',createGlobalPrequizRouter({...common,service:services.prequiz}));
  if(services.quiz)router.use('/quizzes',createGlobalQuizRouter({...common,service:services.quiz}));
  return router;
}
module.exports={createSuperAdminRouter};
