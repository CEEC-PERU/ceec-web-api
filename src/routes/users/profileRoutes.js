const express = require('express');
const router = express.Router();
const profileController = require('../../controllers/users/profileController');
const authenticateToken = require('../../middlewares/authenticationMiddleware');
const { createProfileGuard } = require('../../authorization/profile-access');
const deps = {
  loadUser: (id) => require('../../models/userModel').findByPk(id),
  loadRoles: () => require('../../models/roleModel').findAll({ attributes: ['role_id','name'] }),
  loadProfile: (id) => require('../../models/profileModel').findByPk(id),
};



router.post('/profiles/:user_id', authenticateToken, createProfileGuard({ ...deps, action:'writeUser' }), profileController.createProfile);
router.get('/profiles/:profileId', authenticateToken, createProfileGuard({ ...deps, action:'readProfile' }), profileController.getProfileById);
router.put('/profiles/:user_id', authenticateToken, createProfileGuard({ ...deps, action:'writeUser' }), profileController.updateProfile);
router.delete('/profiles/:profileId', authenticateToken, (req,res) => res.sendStatus(409));
router.get('/profiles', authenticateToken, (req,res) => res.sendStatus(403));
//Queries customized
router.get('/alldata/:userId', authenticateToken, createProfileGuard({ ...deps, action:'readUser' }), profileController.getAllUserProfileData);

router.get('/document-types/', authenticateToken, profileController.getDocumentTypes);

module.exports = router;
