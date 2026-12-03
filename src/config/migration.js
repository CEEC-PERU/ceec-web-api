const { sequelize } = require('./database');
const { shouldSyncSchema } = require('./schema-sync-config');
const syncSchema = shouldSyncSchema(process.env.DB_SCHEMA_SYNC);
const DocumentType = require('../models/documentTypeModel');
const Course = require('../models/courseModel');
const Evaluation = require('../models/evaluationModel')
const Quizz = require('../models/quizzModel')
const QuizzType = require('../models/quizzTypeModel')
const Module = require('../models/moduleModel');
const CourseStudent = require('../models/courseStudent');
const User = require('../models/userModel');
const AppSession = require('../models/appSessionModel');
const Profile = require('../models/profileModel');
const DictionaryQuiz = require('../models/dictionaryModel');
const FlashCard  = require('../models/flashCardModel');
const Role  = require('../models/roleModel');
const  preQuizzResultModel  = require('../models/preQuizzResultModel');
// Sincronizar con la base de datos 
async function authenticateDatabase() {
    try {
      await sequelize.authenticate();
      if (syncSchema) await sequelize.sync();
      console.log('Conexión a la base de datos establecida con éxito');
    } catch (error) {
      console.error('Error al conectar con la base de datos:', error);
      throw error;
    }
  }
  module.exports = {
    authenticateDatabase,
  };
