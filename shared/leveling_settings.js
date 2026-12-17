export const xpRates = ['0.25','0.5','0.75','1','1.5','2','2.5','3'];
// Legacy values are kept active until an administrator explicitly configures the new editor.
export function announcementDraft(levels, progression) {
  if (levels.announcementMode !== 'legacy') return levels;
  return {...levels,announcementMode:levels.announce?'custom':'off',announcementMessage:progression.enabled?progression.announcement:levels.announcementMessage};
}
export function effectiveProgression(p) {
  if(p.enabled)return {...p,voiceMin:p.voiceMin<0?p.voiceXP:p.voiceMin,voiceMax:p.voiceMax<0?p.voiceXP:p.voiceMax};
  // Previously disabled progression must not unexpectedly activate when the reward editor is saved.
  return {...p,voiceEnabled:false,roleMode:'except',channelMode:'except',excludedRoles:[],excludedChannels:[],bonusRoles:[],bonusChannels:[],voiceMin:p.voiceMin<0?p.voiceXP:p.voiceMin,voiceMax:p.voiceMax<0?p.voiceXP:p.voiceMax};
}
export function shouldAnnounce(levels, level, rewards) {
  if(levels.announcementMode==='legacy')return !!levels.announce;
  return levels.announcementMode!=='off'&&level>=levels.announcementMinimum&&(!levels.announcementOnlyRewards||rewards.length>0);
}
export function newRewardRows(rows, legacy) {
  return legacy?.rewardRole&&!rows.some(r=>r.data.role===legacy.rewardRole)
    ? [...rows,{id:'legacy',data:{role:legacy.rewardRole,level:legacy.rewardLevel,name:'Legacy reward'},legacy:true}]
    : rows;
}
