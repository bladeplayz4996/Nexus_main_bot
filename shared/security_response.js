// Explicit Nexus-owned rules, independent of proprietary risk/heat algorithms.
export const nukeFilters=[
 ['kickBan','Kicks & bans',5,10,50,true],
 ['roleCreate','Role creations',5,10,50,true],
 ['roleDelete','Role deletions',5,10,50,true],
 ['channelCreate','Channel creations',4,12,50,true],
 ['channelDelete','Channel deletions',3,8,50,true],
 ['webhookCreate','Webhook creations',3,10,15,false],
 ['webhookDelete','Webhook deletions',3,10,15,false]
];
export const nukeFilterKeys=nukeFilters.flatMap(([k])=>[k+'Enabled',k+'Minute',k+'Hour',k+'Heat']);
export const nukeGeneralKeys=['enabled','detectPrunes','guardVanity','autoQuarantine','strictMode','strictMemberRole','monitorPublicRoles','monitorChannelPermissions','trustedUsers'];
export const raidKeys=['enabled','channel','joinsPerMinute','youngAgeDays','youngRatio','responseMinutes','respondAutomatically','pauseInvites','forceVerification','kickYoung','pauseCrediting'];
export function raidWindow(rows,c,now=Date.now()){
 const recent=rows.filter(r=>now-r.at<60000&&r.at<=now);
 const young=recent.filter(r=>r.young).length,ratio=recent.length?100*young/recent.length:0;
 return {recent,joins:recent.length,young,ratio,trigger:recent.length>=c.joinsPerMinute&&ratio>=c.youngRatio};
}
export function nukeWindow(rows,c,now=Date.now()){
 const recent=rows.filter(r=>r.at<=now&&r.at>now-3600000&&c[r.filter+'Enabled']);
 const heat=recent.filter(r=>now-r.at<60000).reduce((s,r)=>s+c[r.filter+'Heat'],0);
 const limits=nukeFilters.flatMap(([k,label])=>{
  if(!c[k+'Enabled'])return [];
  const events=recent.filter(r=>r.filter===k),minute=events.filter(r=>now-r.at<60000).length,hour=events.length;
  return minute>=c[k+'Minute']||hour>=c[k+'Hour']?[{key:k,label,minute,hour}]:[];
 });
 return {heat,limits,trigger:heat>=100||limits.length>0};
}
export function restoreBit(current,applied,before){return current===applied?{restore:true,value:before}:current===before?{restore:false,done:true}:{restore:false,conflict:true};}
