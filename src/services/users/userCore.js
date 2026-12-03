'use strict';
function createUserCore(User, {hashPassword = (password) => require('bcrypt').hash(password, 10)} = {}) {
  return {
    async createUser(data, options) {
      if (!data || typeof data.password !== 'string' || data.password.length < 6 || Buffer.byteLength(data.password, 'utf8') > 72) throw new TypeError('Invalid password length');
      const password = await hashPassword(data.password);
      return User.create({ ...data, password, is_blocked: false }, options);
    },
    async updateUser(id, data, options = {}) {
      const {expectedRole, expectedClient, ...rest} = options;
      return User.update(data, { where: { user_id: id, ...(expectedRole === undefined ? {} : {role_id: expectedRole}), ...(Object.hasOwn(options,'expectedClient') ? {client_id: expectedClient} : {}) }, ...rest });
    },
    async getUserById(id) { return User.findByPk(id); },
    async listUsers(clientId, roleId) {
      const where={...(clientId ? {client_id:clientId}:{}),...(roleId ? {role_id:roleId}:{})};
      return User.findAll({ attributes: ['user_id','email','role_id','client_id','is_blocked'], ...(Object.keys(where).length ? {where} : {}) });
    },
  };
}
module.exports = { createUserCore };
