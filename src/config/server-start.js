'use strict';
async function startServer({authenticateDatabase,server,port,announce}) {
  if(typeof authenticateDatabase!=='function'||!server||typeof server.listen!=='function'||typeof announce!=='function')throw new TypeError('Invalid server startup dependencies');
  await authenticateDatabase();
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,()=>{server.removeListener('error',reject);resolve();});
  });
  announce();
}
module.exports={startServer};
