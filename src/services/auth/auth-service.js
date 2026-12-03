'use strict';
const { getConfiguredTokenService } = require('../../authorization/token-service');

function createAuthService({ User, tokenService, handleFailedLoginAttempt, resetFailedLoginAttempts }) {
  return async function authService({ email, password }) {
    const userFound = await User.findOne({ where: { email } });
    if (!userFound) return { code: 401, msg: 'Usuario ó Contraseña inválida' };
    if (userFound.is_blocked) return { code: 401, msg: 'Cuenta bloqueada' };
    const match = await User.comparePassword(password, userFound.password);
    if (!match) {
      await handleFailedLoginAttempt(userFound);
      return { code: 401, msg: 'Usuario ó Contraseña inválida', possibleAttemps: 5 - userFound.failed_login_attempts };
    }
    const signer = tokenService || getConfiguredTokenService();
    const token = signer.sign({ id: userFound.user_id, role: userFound.role_id,
      email: userFound.email, client_id: userFound.client_id, loginTime: new Date() });
    await resetFailedLoginAttempts(userFound);
    return { token };
  };
}

exports.createAuthService = createAuthService;
exports.authService = async function authService(credentials) {
  const User = require('../../models/userModel');
  const { handleFailedLoginAttempt, resetFailedLoginAttempts } = require('../../utils/limitAttempts');
  return createAuthService({ User, handleFailedLoginAttempt, resetFailedLoginAttempts })(credentials);
};
