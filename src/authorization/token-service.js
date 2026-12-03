'use strict';

const jwt = require('jsonwebtoken');
const validId = (value) => Number.isSafeInteger(value) && value > 0;

// Inject a high-entropy secret from trusted runtime configuration, never source code.
function createTokenService({ secret } = {}) {
  if (!(typeof secret === 'string' || Buffer.isBuffer(secret)) ||
      Buffer.byteLength(secret) < 32 || (typeof secret === 'string' && !secret.trim())) {
    throw new TypeError('JWT secret must contain at least 32 bytes');
  }
  const key = Buffer.from(secret);
  return Object.freeze({
    sign(identity) {
      if (!identity || !validId(identity.id)) throw new TypeError('Valid identity is required');
      const { id, role, email, client_id, loginTime } = identity;
      return jwt.sign({ id, role, email, client_id, loginTime }, key, { algorithm: 'HS256', expiresIn: '24h' });
    },
    verify(token) {
      const claims = jwt.verify(token, key, { algorithms: ['HS256'] });
      if (!claims || typeof claims !== 'object' || !validId(claims.id) ||
          !Number.isSafeInteger(claims.exp) || !Number.isSafeInteger(claims.iat) || claims.exp <= claims.iat) {
        throw new Error('Invalid JWT claims');
      }
      return claims;
    },
  });
}

function getConfiguredTokenService() {
  return createTokenService({ secret: process.env.JWT_SECRET });
}

module.exports = { createTokenService, getConfiguredTokenService };
