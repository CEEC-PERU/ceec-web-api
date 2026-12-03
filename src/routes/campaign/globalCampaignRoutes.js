'use strict';
const {createGlobalReadRouter}=require('../../authorization/global-read-router');

// Unmounted global reads. Client ownership and all mutations remain disabled.
function createGlobalCampaignRouter({campaignService,...deps}) {
  return createGlobalReadRouter({...deps,operation:'campaigns.read',idField:'campaign_id',fields:['campaign_id','name','description','limit_date'],getAll:()=>campaignService.getAllCampaigns(),getById:id=>campaignService.getCampaignById(id)});
}
module.exports={createGlobalCampaignRouter};
