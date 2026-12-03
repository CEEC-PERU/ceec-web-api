'use strict';
function createClientService(Client) {
  return {
    create: async (data, options) => Client.create(data, options),
    getAll: async () => Client.findAll(),
    getById: async id => Client.findByPk(id),
    update: async (id, data, options) => Client.update(data, { where: { client_id: id }, ...options }),
    delete: async id => Client.destroy({ where: { client_id: id } }),
  };
}
const live = () => createClientService(require('../../models/ClientModel'));
module.exports = {
  createClientService,
  create: (...args) => live().create(...args), getAll: (...args) => live().getAll(...args),
  getById: (...args) => live().getById(...args), update: (...args) => live().update(...args),
  delete: (...args) => live().delete(...args),
};
