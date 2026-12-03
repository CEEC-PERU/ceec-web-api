'use strict';

// Fixed allowlist: tests that do not load native addons or start child processes.
for (const name of [
  'local-isolation.test.js', 'schema-sync-config.test.js', 'database-tls.test.js', 'server-start.test.js', 'authorization.test.js', 'authorization-middleware.test.js',
  'authorization-express.test.js', 'authorization-jwt.test.js', 'socket-transport.test.js', 'socket-revocation.test.js',
  'user-access.test.js', 'user-routes-security.test.js', 'profile-access.test.js', 'profile-query.test.js', 'global-profile-audited.test.js', 'content-service-errors.test.js',
  'global-clients.test.js', 'global-clients-audit.test.js', 'http-revocation.test.js', 'audit-transaction.test.js',
  'token-service.test.js', 'historical-block-status.test.js', 'global-users-audited.test.js', 'audit-migration.test.js', 'superadmin-role-migration.test.js', 'bootstrap-isolated.test.js', 'bootstrap-sequelize.test.js', 'global-campaigns.test.js', 'global-campaign-write.test.js', 'global-learning-read.test.js', 'global-evaluations-read.test.js', 'identity-route.test.js', 'superadmin-local-flow.test.js', 'user-list-guard.test.js', 'user-list-query.test.js', 'superadmin-composition.test.js', 'superadmin-mount.test.js',
]) require(`../${name}`);
