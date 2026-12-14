import {PermissionFlagsBits as P} from 'discord.js';
import {getDatabase} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {securityRoleSafe} from '../global_addons/permission_guard.js';
import {scoreChecks,gateRules} from '../../shared/security_settings.js';
import {safeReviewDestination} from './security_alerts.js';
const dangerous=P.Administrator|P.ManageGuild|P.ManageRoles|P.ManageChannels|P.ManageWebhooks|P.ManageMessages|P.KickMembers|P.BanMembers|P.ModerateMembers;
export async function securityOverview(g){
 const [s,v,j,r,n,h,l,m]=await Promise.all(['security_general','verification','join_gate','anti_raid','anti_nuke','honeypot','emergency','automod_next'].map(k=>config(g.id,k)));
 const lockdownActive=!!(await getDatabase().collection('lockdown_modes').findOne({guild_id:g.id,active:true})||await getDatabase().collection('lockdown_changes').findOne({guild_id:g.id,mode:{$in:['channels','roles']}})||await getDatabase().collection('lockdown_channels').findOne({guild_id:g.id}));
 const me=g.members.me,role=id=>g.roles.cache.get(id),channels=[...g.channels.cache.values()].filter(c=>c.type!==4&&!c.isThread?.());
 const checks=[],add=(label,weight,ok,note)=>checks.push({label,weight,ok:!!ok,note});
 const privateReview=g.channels.cache.get(s.reviewChannel),main=role(s.mainUserRole),quarantine=role(s.quarantineRole);
 const canParticipate=(c,r)=>c.permissionsFor(r)?.has(P.ViewChannel|([2,13].includes(c.type)?P.Connect:P.SendMessages));
 const publicWritable=channels.filter(c=>canParticipate(c,g.roles.everyone));
 const quarantineWritable=quarantine?channels.filter(c=>canParticipate(c,quarantine)):channels;
 const dangerousEveryone=g.roles.everyone.permissions.any(dangerous)||channels.some(c=>((c.permissionOverwrites?.cache.get(g.id)?.allow.bitfield??0n)&dangerous)!==0n);
 const elevated=[...g.roles.cache.values()].filter(r=>!r.managed&&r.id!==g.id&&r.permissions.any(dangerous)&&me?.roles.highest.comparePositionTo(r)<=0);
 add('Bot permission coverage',12,me?.permissions.has(P.ManageRoles|P.ViewAuditLog|P.KickMembers|P.BanMembers|P.ModerateMembers|P.ManageChannels|P.ManageMessages),'Nexus needs its moderation and audit permissions for the enabled protections.');
 add('Gateway member intent',5,process.env.MEMBERS_INTENT==='true','Enable Server Members Intent in the Developer Portal and MEMBERS_INTENT in the environment.');
 add('Public role safety',10,!dangerousEveryone,'Remove dangerous permissions from @everyone and its channel overwrites.');
 add('Role hierarchy',10,elevated.length===0,elevated.length+' unmanaged elevated role(s) at or above Nexus.');
 add('Main member role',8,await securityRoleSafe(g,main),'Configure an assignable, unprivileged Main user role.');
 add('Quarantine role',7,await securityRoleSafe(g,quarantine)&&s.mainUserRole!==s.quarantineRole,'Configure a distinct safe quarantine role.');
 add('Admission isolation',10,publicWritable.length===0&&quarantineWritable.length===0,publicWritable.length+' public chat/voice channel(s); '+quarantineWritable.length+' accessible with quarantine. Restrict chat and voice to admitted roles.');
 add('Private review channel',6,s.moderatorRoles.length>0&&safeReviewDestination(g,privateReview,s)&&privateReview?.permissionsFor(me)?.has(P.ViewChannel|P.SendMessages|P.EmbedLinks),'Configure a private, writable review channel and moderator role.');
 add('Join Gate coverage',8,j.enabled&&j.botAdditionEnabled&&j.unverifiedBotEnabled&&gateRules.filter(([key])=>j[key+'Enabled']).length>=4,'Enable bot addition rules and at least four independent filters.');
 add('Verification',7,v.enabled&&!!main&&!!quarantine,'Enable DM CAPTCHA and configure admission roles.');
 add('Raid protection',5,r.enabled&&r.respondAutomatically&&(r.pauseInvites||r.forceVerification||r.kickYoung||r.pauseCrediting),'Enable join-wave response, not just alerts.');
 add('Anti-Nuke',7,n.enabled&&n.autoQuarantine&&!!quarantine,'Enable Anti-Nuke quarantine with a valid role.');
 add('AutoMod',5,m.configured&&m.enabled&&process.env.MESSAGE_CONTENT_INTENT==='true','Enable Nexus AutoMod and Message Content Intent.');
 return {name:g.name,id:g.id,shard:g.shardId??0,members:g.memberCount,type:g.features.includes('COMMUNITY')?'Community':'Standard',score:scoreChecks(checks),checks,systems:[
 ['Join Gate',j.enabled],['Verification',v.enabled],['Raid Protection',r.enabled],['Anti-Nuke',n.enabled],['AutoMod',m.enabled],['Honeypot',h.enabled],['Lockdown',lockdownActive]
 ]};
}
