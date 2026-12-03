'use strict';
const { Server } = require('socket.io');
const { getConfiguredTokenService } = require('../authorization/token-service');

function attachSocketHandlers(io, { tokenService, loadUser, createSession }) {
  const activeUsers = new Map();
  const room = 'authenticated-users';
  async function current(token) {
    const claims = (tokenService || getConfiguredTokenService()).verify(token);
    const user = await loadUser(claims.id);
    if (!user || user.user_id !== claims.id || user.is_blocked ||
        !Number.isSafeInteger(user.role_id) || user.role_id <= 0 || user.role_id !== claims.role ||
        (user.client_id ?? null) !== (claims.client_id ?? null)) throw new Error('Invalid identity');
    return user;
  }
  async function publish() {
    const valid=[];
    for (const [id, entry] of [...activeUsers]) {
      try { await current(entry.token); if (activeUsers.get(id) === entry) valid.push(entry); }
      catch (_) { if (activeUsers.get(id) === entry) { activeUsers.delete(id); await entry.socket.leave(room); entry.socket.disconnect(true); } }
    }
    const users=[...new Set(valid.map(entry=>entry.userId))];
    for (const entry of valid) if (activeUsers.get(entry.socket.id) === entry) entry.socket.emit('active-users',users);
  }
  io.on('connection', (socket) => {
    let session = null;
    let authenticating = false;
    async function finish() {
      const active = session;
      session = null;
      activeUsers.delete(socket.id);
      socket.leave(room);
      await publish();
      if (!active) return;
      try {
        await current(active.token);
        await createSession({ user_id: active.userId, start_time: active.startedAt, end_time: new Date().toISOString() });
      } catch (_) { /* Fail closed when identity or session storage is unavailable. */ }
    }
    socket.on('login', async (data) => {
      if (session || authenticating) return socket.disconnect(true);
      authenticating = true;
      try {
        const user = await current(data?.userToken);
        if (socket.disconnected) return;
        session = { token: data.userToken, userId: user.user_id, startedAt: new Date().toISOString() };
        activeUsers.set(socket.id, {userId:user.user_id,token:data.userToken,socket});
        await socket.join(room);
        await publish();
      } catch (_) { socket.disconnect(true); }
      finally { authenticating = false; }
    });
    socket.on('logout', finish);
    socket.on('disconnect', finish);
  });
}

function SocketService(server) {
  const io = new Server(server);
  attachSocketHandlers(io, {
    loadUser: (id) => require('../models/userModel').findByPk(id),
    createSession: (data) => require('./users/appSessionService').createAppSessionService(data),
  });
  return io;
}
module.exports = SocketService;
module.exports.attachSocketHandlers = attachSocketHandlers;
