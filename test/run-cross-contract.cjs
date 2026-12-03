'use strict';
// Optional cross-repository check, separate from the standalone backend suite.
const path=require('node:path');const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),front=path.resolve(root,'../mind-bloom');
const allowed=['SYSTEMROOT','WINDIR','TEMP','TMP','PATH','COMSPEC','PATHEXT','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE'],env={};
for(const key of allowed)if(process.env[key]!==undefined)env[key]=process.env[key];
const args=['--permission',...['src','test','node_modules','package.json'].map(p=>`--allow-fs-read=${path.join(root,p)}`),...['src/services/superAdmin.service.ts','src/navigation/superAdminAccess.ts','node_modules/typescript'].map(p=>`--allow-fs-read=${path.join(front,p)}`),'--require',path.join(root,'test/support/local-isolation.cjs'),path.join(root,'test/superadmin-cross-contract.test.js')];
const result=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});if(result.error){console.error(result.error.message);process.exitCode=1;}else process.exitCode=result.status??1;
