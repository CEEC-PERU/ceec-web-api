'use strict';
function shouldSyncSchema(value) {
  if (value === undefined || value === 'true') return true;
  if (value === 'false') return false;
  throw new Error('DB_SCHEMA_SYNC must be true or false');
}
module.exports={shouldSyncSchema};
