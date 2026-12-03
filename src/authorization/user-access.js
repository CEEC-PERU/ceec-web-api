'use strict';
const { createAuthorizer } = require('./authorize');
const known = ['student', 'admin', 'useradmin', 'superadmin'];
const allowedTargets = { student: [], useradmin: ['student'], admin: ['student', 'useradmin'], superadmin: ['student', 'useradmin', 'admin'] };
const grants = { student: ['users.self'], useradmin: ['users.self','users.create','users.update','users.read'], admin: ['users.self','users.create','users.update','users.read'], superadmin: ['users.self','users.create','users.update','users.read'] };
const id = n => Number.isSafeInteger(n) && n > 0;

function createUserAccessGuard({ action, loadUser, loadRoles, clientExists }) {
  if (!['create','createUserAdmin','update','read'].includes(action) || [loadUser,loadRoles,clientExists].some(x=>typeof x!=='function')) throw new TypeError('Invalid access configuration');
  return async (req,res,next) => {
    try {
      if (!id(req.user?.id)) return res.sendStatus(401);
      const actor = await loadUser(req.user.id);
      if (!actor || actor.user_id !== req.user.id || actor.is_blocked !== false) return res.sendStatus(403);
      const rows = await loadRoles();
      if (!Array.isArray(rows)) return res.sendStatus(503);
      const roles = {};
      for (const row of rows) if (known.includes(row.name)) {
        if (Object.hasOwn(roles,row.name) || !id(row.role_id)) return res.sendStatus(503);
        roles[row.name] = row.role_id;
      }
      const actorRole = known.find(name=>roles[name]===actor.role_id);
      if (!actorRole) return res.sendStatus(403);
      const permissions = Object.fromEntries(Object.entries(grants).filter(([name])=>Object.hasOwn(roles,name)));
      const authorize = createAuthorizer({roles,permissions});
      const body = req.body;
      if (action !== 'read' && (!body || typeof body !== 'object' || Array.isArray(body))) return res.sendStatus(400);
      let targetClient, targetRole, operation;
      if (action === 'update' || action === 'read') {
        if (!/^[1-9]\d*$/.test(req.params.id || '')) return res.sendStatus(400);
        const targetId = Number(req.params.id);
        if (!id(targetId)) return res.sendStatus(400);
        if (action === 'update' && (Object.keys(body).some(k=>k!=='email') || typeof body.email !== 'string' || !body.email.trim())) return res.sendStatus(403);
        const target = await loadUser(targetId);
        if (!target) return res.sendStatus(404);
        targetClient = target.client_id;
        targetRole = known.find(name=>roles[name]===target.role_id);
        if (target.user_id === actor.user_id) operation = 'users.self';
        else { operation = action === 'read' ? 'users.read' : 'users.update'; if (!allowedTargets[actorRole].includes(targetRole)) return res.sendStatus(403); }
      } else {
        const fields = ['email','password','role_id','client_id'];
        if (Object.keys(body).some(k=>!fields.includes(k)) || typeof body.email!=='string' || !body.email.trim() || typeof body.password!=='string' || body.password.length<6 || Buffer.byteLength(body.password,'utf8')>72) return res.sendStatus(400);
        const roleId = action==='createUserAdmin' && body.role_id===undefined ? roles.useradmin : body.role_id;
        if (action==='createUserAdmin' && roleId!==roles.useradmin) return res.sendStatus(403);
        targetRole = known.find(name=>roles[name]===roleId);
        targetClient = body.client_id; operation = 'users.create';
        if (!allowedTargets[actorRole].includes(targetRole)) return res.sendStatus(403);
        if (!id(targetClient) || !(await clientExists(targetClient))) return res.sendStatus(403);
        req.body = { email:body.email, password:body.password, role_id:roleId, client_id:targetClient };
      }
      const selfGlobal = operation==='users.self' && actorRole==='superadmin' && targetClient == null;
      if (selfGlobal) {
        if (!authorize({actor,operation,scope:{type:'global'}}).allowed) return res.sendStatus(403);
      } else if (!id(targetClient) || !authorize({actor,operation,scope:{type:'client',clientId:targetClient},resourceClientId:targetClient}).allowed) return res.sendStatus(403);
      return next();
    } catch (_) { return res.sendStatus(503); }
  };
}
module.exports = { createUserAccessGuard };
