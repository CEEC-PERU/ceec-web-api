'use strict';
// An explicit CA replaces Node's default trust roots for this connection.
function databaseTlsOptions(env) {
  const ssl={rejectUnauthorized:true};
  if (env.DB_SSL_CA !== undefined) {
    if(typeof env.DB_SSL_CA !== 'string' || !env.DB_SSL_CA.trim())throw new Error('DB_SSL_CA must be a non-empty PEM certificate bundle');
    ssl.ca=env.DB_SSL_CA;
  }
  return ssl;
}
module.exports={databaseTlsOptions};
