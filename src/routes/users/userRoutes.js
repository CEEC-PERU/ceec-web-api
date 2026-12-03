
const express = require('express');
const router = express.Router();
const userController = require('../../controllers/users/userControllers');

const authenticateToken = require('../../middlewares/authenticationMiddleware');
const { createUserAccessGuard } = require('../../authorization/user-access');
const { createUserListGuard } = require('../../authorization/user-list-guard');
const deps = {
  loadUser: (id) => require('../../models/userModel').findByPk(id),
  loadRoles: () => require('../../models/roleModel').findAll({ attributes: ['role_id', 'name'] }),
  clientExists: async (id) => Boolean(await require('../../models/ClientModel').findByPk(id)),
};


router.post('/new', authenticateToken, createUserAccessGuard({ ...deps, action: 'create' }), userController.createUser);
router.get('/users/:id', authenticateToken, createUserAccessGuard({ ...deps, action: 'read' }), userController.getUserById);
router.put('/users/:id', authenticateToken, createUserAccessGuard({ ...deps, action: 'update' }), userController.updateUser);
// Destructive deletion remains disabled until dependency and retention rules are approved.
router.delete('/users/:id', authenticateToken, (req, res) => res.sendStatus(409));
router.get('/useradmin', authenticateToken, createUserListGuard(deps), userController.getByRoleIdAndClientId);
router.post('/createuserAdmin', authenticateToken, createUserAccessGuard({ ...deps, action: 'createUserAdmin' }), userController.createUserAdmin);

//todos los usuarios : admin , estudiantes : http://localhost:4100/api/users/all
router.get('/all', authenticateToken,createUserListGuard(deps),userController.getAllUsers);

router.get('/users', authenticateToken, createUserListGuard(deps), userController.getAllUsers);
router.get('/students', authenticateToken, createUserListGuard(deps), userController.getAllStudents);
router.get('/student-statistics/:client_id', authenticateToken, createUserListGuard({...deps,clientParam:'client_id'}), userController.getCourseStudentsStatistics);
// Course ownership and sharing must be verified before exposing this list.
router.get('/students-for-course/:course_id', authenticateToken, (req,res)=>res.sendStatus(403));

module.exports = router;
