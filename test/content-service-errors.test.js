'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
function load(file,modelName,model){const source=fs.readFileSync(path.join(__dirname,'../src/services',file),'utf8');const module={exports:{}};const localRequire=name=>name===modelName?model:{};vm.runInNewContext('(function(require,module,exports,console){'+source+'\n})',{ })(localRequire,module,module.exports,{error:()=>{}});return module.exports;}
test('flashcard service reports storage failures instead of reporting a successful creation',async()=>{
 const failure=new Error('synthetic failure');const service=load('courses/flashCardService.js','../../models/flashCardModel',{create:async()=>{throw failure;}});
 await assert.rejects(service.createFlashCard({module_id:1}),e=>e===failure);
});
test('campaign-course service reports storage failures instead of hiding them',async()=>{
 const failure=new Error('synthetic failure');const service=load('campaign/campaignCourseService.js','../../models/campaignCourse',{create:async()=>{throw failure;}});
 await assert.rejects(service.createCampaignCourse({campaign_id:1,course_id:1}),e=>e===failure);
});
test('successful content creation preserves the existing return contract',async()=>{
 const record={id:123};for(const [file,name] of [['courses/flashCardService.js','../../models/flashCardModel'],['campaign/campaignCourseService.js','../../models/campaignCourse']]){
  const service=load(file,name,{create:async()=>record});const fn=file.startsWith('courses')?service.createFlashCard:service.createCampaignCourse;assert.equal(await fn({}),record);
 }
});
