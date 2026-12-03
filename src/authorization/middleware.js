'use strict';

const validId = (value) => Number.isSafeInteger(value) && value > 0;

// verifyToken must verify signature, expiry and accepted algorithms; loadUser
// must fetch current role and block status, never trust other JWT claims.
// resolveResource must resolve ownership from a trusted source, not a body ID.
function createAuthorizationMiddleware({ verifyToken, loadUser, resolveResource, authorize, operation } = {}) {
  if ([verifyToken, loadUser, resolveResource, authorize].some((fn) => typeof fn !== 'function') ||
      typeof operation !== 'string' || !/^[a-z]+(?:\.[a-z]+)+$/.test(operation)) {
    throw new TypeError('Explicit authorization dependencies and operation are required');
  }
  return async function authorizationMiddleware(req, res, next) {
    const header = req.headers?.authorization;
    const match = typeof header === 'string' && /^Bearer ([^\s]+)$/i.exec(header);
    if (!match) return res.status(401).json({ message: 'Unauthenticated' });

    let claims;
    try {
      claims = await verifyToken(match[1]);
    } catch (_) {
      return res.status(401).json({ message: 'Unauthenticated' });
    }
    if (!claims || !validId(claims.id)) return res.status(401).json({ message: 'Unauthenticated' });

    try {
      const actor = await loadUser(claims.id);
      if (!actor || actor.user_id !== claims.id) return res.status(403).json({ message: 'Forbidden' });
      const resource = await resolveResource({ req, actor });
      if (!resource || typeof resource !== 'object') return res.status(403).json({ message: 'Forbidden' });
      const result = await authorize({ actor, operation, scope: resource.scope, resourceClientId: resource.resourceClientId });
      if (result?.allowed !== true) return res.status(403).json({ message: 'Forbidden' });
    } catch (_) {
      return res.status(503).json({ message: 'Authorization unavailable' });
    }
    return next();
  };
}

module.exports = { createAuthorizationMiddleware };
