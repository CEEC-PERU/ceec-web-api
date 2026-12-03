'use strict';
function profileQuery(userId,{Profile,DocumentType}) {
  return {where:{user_id:userId},attributes:{exclude:['password']},include:[{
    model:Profile,required:true,include:[{model:DocumentType,required:false}],
  }]};
}
module.exports={profileQuery};
