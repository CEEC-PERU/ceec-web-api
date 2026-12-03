'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');

test('existing list service applies server-derived client and role filters',async()=>{
  const source=fs.readFileSync(path.join(__dirname,'../src/services/users/userService.js'),'utf8');let query;
  const User={findAll:async options=>{query=options;return [];}},module={exports:{}};
  const fakeRequire=name=>name==='../../models/userModel'?User:name==='bcrypt'?{}:name==='./userCore'?{createUserCore:()=>({})}:{};
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`,{console})(fakeRequire,module,module.exports);
  const scope={clientId:10,roleIds:[1,2,3],studentRoleId:1,useradminRoleId:3};
  await module.exports.getAllUsers(scope);assert.equal(query.where.client_id,10);assert.equal(query.where.role_id.length,3);
  await module.exports.getAllStudents(scope);assert.equal(query.where.client_id,10);assert.equal(query.where.role_id,1);
  await module.exports.getByRoleIdAndClientId(scope);assert.equal(query.where.client_id,10);assert.equal(query.where.role_id,3);
  await assert.rejects(module.exports.getAllUsers());await assert.rejects(module.exports.getAllStudents());
});
