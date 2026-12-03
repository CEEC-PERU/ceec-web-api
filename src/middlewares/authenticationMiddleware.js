'use strict';
const { getConfiguredTokenService } = require('../authorization/token-service');

function createAuthenticationMiddleware({ tokenService, loadUser = (id) => require('../models/userModel').findByPk(id) } = {}) {
  return async function authenticateToken(req, res, next) {
    const header = req.header('Authorization');
    if (!header) return res.status(401).json({ message: 'Token de autenticación faltante' });
    let verifier;
    try { verifier = tokenService || getConfiguredTokenService(); }
    catch (_) { return res.status(503).json({ message: 'Autenticación no disponible' }); }
    try {
      const token = header.startsWith('Bearer ') ? header.slice(7) : header;
      req.user = verifier.verify(token);
    } catch (_) { return res.status(403).json({ message: 'Token de autenticación no válido' }); }
    try {
      const current = await loadUser(req.user.id);
      if (!current || current.user_id !== req.user.id || ![false, null].includes(current.is_blocked) ||
          !Number.isSafeInteger(current.role_id) || current.role_id <= 0 || req.user.role !== current.role_id ||
          (req.user.client_id ?? null) !== (current.client_id ?? null)) {
        return res.status(403).json({ message: 'Acceso revocado' });
      }
      req.user = { ...req.user, role: current.role_id, client_id: current.client_id };
    } catch (_) { return res.status(503).json({ message: 'Autenticación no disponible' }); }
    return next();
  };
}
module.exports = createAuthenticationMiddleware();
module.exports.createAuthenticationMiddleware = createAuthenticationMiddleware;
