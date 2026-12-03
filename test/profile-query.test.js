'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {profileQuery}=require('../src/services/users/profile-query');
test('profile query retains the profile when the optional document type is missing',()=>{
 const Profile={},DocumentType={};const q=profileQuery(64,{Profile,DocumentType});
 assert.equal(q.where.user_id,64);assert.deepEqual(q.attributes.exclude,['password']);
 assert.equal(q.include[0].model,Profile);assert.equal(q.include[0].required,true);
 assert.equal(q.include[0].include[0].model,DocumentType);assert.equal(q.include[0].include[0].required,false);
});
