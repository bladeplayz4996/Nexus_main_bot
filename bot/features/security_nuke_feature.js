import {nukeWindow} from '../../shared/security_response.js';
import {dangerousPermissions} from './lockdown.js';
import { config } from '../global_addons/config_service.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { q, audit } from '../global_addons/db.js';
import { securityRoleSafe, assertOwner } from '../global_addons/permission_guard.js';
import { AppError, logError } from '../global_addons/error_logger.js';
import { securityAlert } from './security_alerts.js';
import { getDatabase } from '../global_addons/db.js';
import { randomUUID } from 'node:crypto';
import { command, reply } from '../commands/common.js';
import { PermissionFlagsBits as P, AuditLogEvent } from 'discord.js';

const filters=new Map([
 [AuditLogEvent.MemberKick,'kickBan'],[AuditLogEvent.MemberBanAdd,'kickBan'],
 [AuditLogEvent.RoleCreate,'roleCreate'],[AuditLogEvent.RoleDelete,'roleDelete'],
 [AuditLogEvent.ChannelCreate,'channelCreate'],[AuditLogEvent.ChannelDelete,'channelDelete'],
 [AuditLogEvent.WebhookCreate,'webhookCreate'],[AuditLogEvent.WebhookDelete,'webhookDelete']
]);
const dangerous=dangerousPermissions;
const bits=v=>{try{return BigInt(v??0)}catch{return 0n}};
const findChange=(e,k)=>(e.changes??[]).find(x=>x.key===k);
const extraId=e=>e.extra?.id??e.extra?.role?.id??e.extra?.user?.id??null;
const chains=new Map();
function serialized(g,fn){const p=chains.get(g.id)??Promise.resolve(),n=p.catch(()=>{}).then(fn);chains.set(g.id,n);return n.finally(()=>{if(chains.get(g.id)===n)chains.delete(g.id)})}
async function strictViolation(g,e,c,s){
 const publicRoles=new Set([g.id,s.mainUserRole,s.mainBotRole,s.quarantineRole,...s.joinRoles,...s.botJoinRoles].filter(Boolean));
 const roleEvent=[AuditLogEvent.RoleUpdate,AuditLogEvent.RoleCreate].includes(e.action);
 const permission=findChange(e,'permissions'),added=permission?bits(permission.new)&~bits(permission.old)&dangerous:0n;
 if(roleEvent&&added&&(c.strictMode||c.monitorPublicRoles&&publicRoles.has(e.targetId)||e.targetId===s.quarantineRole)){
  return {reason:'Unauthorized dangerous role permissions',repair:async()=>{
   const role=await g.roles.fetch(e.targetId,{force:true}).catch(()=>null);
   if(!role||!role.editable&&role.id!==g.id||String(role.permissions.bitfield)!==String(bits(permission.new)))return 'Role changed or unmanageable; review required';
   await role.setPermissions(role.permissions.bitfield&~added,'Nexus Anti-Nuke rollback of added permissions');return 'New dangerous permissions removed';
  }};
 }
 if(e.action===AuditLogEvent.MemberRoleUpdate&&c.strictMemberRole){
  const ids=(findChange(e,'$add')?.new??[]).map(x=>x.id).filter(id=>{const role=g.roles.cache.get(id);return role&&dangerousRole(g,role)});
  const held=(await q('record.get',[g.id,'quarantine',e.targetId])).rows[0]?.data;
  const removedQ=held&&held.status!=='released'&&(findChange(e,'$remove')?.new??[]).some(x=>x.id===s.quarantineRole);
  if(ids.length||removedQ)return {reason:removedQ?'Unauthorized quarantine bypass':'Dangerous role added to a member',repair:async()=>{
   const member=await g.members.fetch({user:e.targetId,force:true}).catch(()=>null);
   if(!member?.manageable||member.id===g.ownerId)return 'Member unmanageable';
   let removed=0,failed=0;for(const id of ids){if(member.roles.cache.has(id)&&g.roles.cache.get(id)?.editable){await member.roles.remove(id,'Nexus unauthorized dangerous grant').then(()=>removed++).catch(()=>failed++)}else if(member.roles.cache.has(id))failed++}
   if(removedQ){const role=g.roles.cache.get(s.quarantineRole);if(await securityRoleSafe(g,role))await member.roles.add(role,'Nexus quarantine hold').catch(()=>failed++);else failed++}
   return removed+' dangerous role(s) removed; '+failed+' failures';
  }};
 }
 if(c.monitorChannelPermissions&&[AuditLogEvent.ChannelOverwriteCreate,AuditLogEvent.ChannelOverwriteUpdate].includes(e.action)){
  const id=extraId(e),allow=findChange(e,'allow'),gain=allow?bits(allow.new)&~bits(allow.old)&dangerous:0n;
  if(id&&publicRoles.has(String(id))&&gain)return {reason:'Dangerous public channel permissions granted',repair:async()=>{
   const ch=await g.channels.fetch(e.targetId,{force:true}).catch(()=>null),over=ch?.permissionOverwrites?.cache.get(String(id));
   if(!over||over.allow.bitfield!==bits(allow.new)||!ch.permissionsFor(g.members.me)?.has(P.ManageRoles))return 'Overwrite changed or unmanageable; review required';
   const patch={};for(const [k,bit] of Object.entries(P))if(gain&bit)patch[k]=(bits(findChange(e,'deny')?.old)&bit)?false:null;
   await ch.permissionOverwrites.edit(String(id),patch,{reason:'Nexus rollback of dangerous public permissions'});return 'New dangerous allow bits removed';
  }};
 }
 if(c.detectPrunes&&e.action===AuditLogEvent.MemberPrune)return {reason:'Unauthorized member prune',repair:null};
 if(c.guardVanity&&e.action===AuditLogEvent.GuildUpdate&&findChange(e,'vanity_url_code')){
  // Discord does not guarantee a bot can reclaim a changed vanity URL. Report
  // the old and new values without attempting an unsupported or risky restore.
  const x=findChange(e,'vanity_url_code');return {reason:'Vanity URL changed ('+String(x.old??'none')+' → '+String(x.new??'none')+')',repair:null};
 }
 return null;
}
function dangerousRole(g,r){
 return r.permissions.any(dangerous)||g.channels.cache.some(ch=>((ch.permissionOverwrites?.cache.get(r.id)?.allow.bitfield??0n)&dangerous)!==0n);
}
async function quarantine(g, m, c, general) {
  const role = g.roles.cache.get(c.quarantineRole);
  if (
    !(await securityRoleSafe(g, role)) ||
    !m.manageable ||
    m.id === g.ownerId
  ) {
    return 'not eligible (hierarchy or role protection)';
  }
  const candidates = m.roles.cache.filter(
    (r) => r.id !== g.id && r.editable && (dangerousRole(g,r)||[general.mainUserRole,general.mainBotRole,...general.joinRoles,...general.botJoinRoles].includes(r.id))
  );

  const key = m.id;
  let old = (await q('record.get', [g.id, 'quarantine', key])).rows[0];
  if (old && old.data.status !== 'released') {
    return 'active quarantine already recorded';
  }
  const snapshot = {
    status: 'pending',
    roles: candidates.map((r) => ({
      id: r.id,
      permissions: String(r.permissions.bitfield),
      dangerous:dangerousRole(g,r),
      removed: false
    })),
    quarantineRole: role.id,
    roleOriginallyPresent: m.roles.cache.has(role.id),
    added: false,
    time: new Date().toISOString(),
    target: m.id
  };
  if (old) {
    await q('record.version_update', [
      g.id,
      'quarantine',
      key,
      snapshot,
      g.client.user.id,
      old.revision
    ]);
  } else {
    const r = await q('record.quarantine.create', [g.id, key, snapshot, g.client.user.id]);
    if (!r.rowCount) {
      return 'another incident is pending';
    }
  }
  const failures = [];
  for (const r of snapshot.roles) {
    try {
      await m.roles.remove(r.id, 'Nexus owner-configured anti-nuke quarantine');
      r.removed = true;
    } catch {
      failures.push(r.id);
    }
  }
  if (!snapshot.roleOriginallyPresent) {
    try {
      await m.roles.add(role, 'Nexus quarantine');
      snapshot.added = true;
    } catch {
      failures.push(role.id);
    }
  }
  const live=await g.members.fetch({user:m.id,force:true}).catch(()=>null);
  const remaining=live?.roles.cache.filter(r=>r.id!==g.id&&dangerousRole(g,r)).map(r=>r.id)??null;
  snapshot.remainingDangerousRoles=remaining;
  snapshot.status=failures.length||!live||remaining.length||g.roles.everyone.permissions.any(dangerous)?'partial':'quarantined';
  snapshot.failures = failures;
  old = (await q('record.get', [g.id, 'quarantine', key])).rows[0];
  await q('record.version_update', [
    g.id,
    'quarantine',
    key,
    snapshot,
    g.client.user.id,
    old.revision
  ]);
  await audit(g.id, g.client.user.id, 'security.quarantine', {
    target: m.id,
    status: snapshot.status,
    roles: snapshot.roles.map((r) => ({ id: r.id, removed: r.removed }))
  });
  return snapshot.status;
}

export async function releaseQuarantine(g, target, actor) {
  if (actor !== g.ownerId) {
    throw new AppError('Only the server owner may release a quarantine', 403);
  }
  const old = (await q('record.get', [g.id, 'quarantine', target])).rows[0];
  if (!old || !['partial', 'quarantined', 'release_partial'].includes(old.data.status)) {
    throw new AppError('No active quarantine record', 404);
  }
  const m = await g.members.fetch(target);
  if (!m.manageable) {
    throw new AppError('Target is outside the bot hierarchy', 403);
  }
  const d = old.data;
  const failures = [];
  for (const r of d.roles.filter((x) => x.removed)) {
    const live = g.roles.cache.get(r.id);
    if (!live?.editable || String(live.permissions.bitfield) !== r.permissions) {
      failures.push(r.id);
      continue;
    }
    try {
      await m.roles.add(live, 'Owner-approved quarantine release');
      r.removed = false;
    } catch {
      failures.push(r.id);
    }
  }
  if (d.added && !failures.length) {
    try {
      if (m.roles.cache.has(d.quarantineRole)) {
        await m.roles.remove(d.quarantineRole, 'Owner-approved quarantine release');
      }
      d.added = false;
    } catch {
      failures.push(d.quarantineRole);
    }
  }
  d.status = failures.length ? 'release_partial' : 'released';
  d.failures = failures;
  const update = await q('record.version_update', [
    g.id,
    'quarantine',
    target,
    d,
    actor,
    old.revision
  ]);
  if (!update.rowCount) {
    throw new AppError('Quarantine record changed during release; inspect audit', 409);
  }
  await audit(g.id, actor, 'security.release', { target, status: d.status, failures });
  return { status: d.status, failures };
}

export async function auditEntry(e,g){
 if(!e.executorId||e.executorId===g.client.user.id||e.executorId===g.ownerId)return;
 // Do not act on delayed audit entries from beyond the monitored hour.
 if(Date.now()-e.createdTimestamp>3600000)return;
 return serialized(g,async()=>{
  const c=await config(g.id,'anti_nuke');if(!c.enabled)return;
  const general=await config(g.id,'security_general');c.quarantineRole=general.quarantineRole;
  if((c.trustedUsers??'').split(',').map(x=>x.trim()).includes(e.executorId))return;
  if(!c.responsePolicy){const legacy=await g.members.fetch(e.executorId).catch(()=>null);if(legacy&&[c.trustedRole,...c.trustedRoles].filter(Boolean).some(id=>legacy.roles.cache.has(id)))return;}
  const f=filters.get(e.action),tracked=f&&c[f+'Enabled'];
  const strict=await strictViolation(g,e,c,general);
  if(!tracked&&!strict)return;
  const saved=await q('record.security_event.create',[g.id,e.id,{filter:tracked?f:null,action:e.action,actor:e.executorId,target:e.targetId??null,targetName:String(e.target?.name??e.target?.username??'').slice(0,100),at:e.createdTimestamp??Date.now(),strict:strict?.reason??null},e.executorId]);
  if(!saved.rowCount)return;
  const events=await getDatabase().collection('records').find({guild_id:g.id,kind:'security_event',actor:e.executorId,created_at:{$gt:new Date(Date.now()-3600000)}}).sort({created_at:-1}).toArray();
  const evaluation=nukeWindow(events.map(x=>x.data),c);
  if(!strict&&!evaluation.trigger)return;
  // Each audit ID is handled once. Strict permission changes are repaired even
  // when the actor has recently triggered another filter.
  let remediation='Not applicable',response='Alert only (auto quarantine off)',member=await g.members.fetch({user:e.executorId,force:true}).catch(()=>null);
  if(c.autoQuarantine){
   if(strict?.repair)try{remediation=await strict.repair()}catch{remediation='Rollback failed — manual review'}
   if(await cooldown(g.id,'security_alert',e.executorId,30)||strict){
    try{response=member?await quarantine(g,member,c,general):'Actor unavailable or left server'}catch(err){logError('quarantine',err);response='Failed — inspect audit log'}
   }else return;
  }else if(!strict&&!await cooldown(g.id,'security_alert',e.executorId,30))return;
  const why=[strict?.reason,...evaluation.limits.map(x=>x.label+': '+x.minute+'/minute, '+x.hour+'/hour'),evaluation.heat>=100?'Heat threshold reached':null].filter(Boolean).join(' · ');
  const notified=member&&!member.user.bot?await member.send({content:'Nexus security · '+g.name+' — '+why+'. Response: '+response,allowedMentions:{parse:[]}}).then(()=>true).catch(()=>false):null;
  const snapshot=(await q('record.get',[g.id,'quarantine',e.executorId])).rows[0]?.data;
  await audit(g.id,e.executorId,'security.threshold',{reason:why,heat:evaluation.heat,response,remediation});
  const user=member?.user??await g.client.users.fetch(e.executorId).catch(()=>null);
  await securityAlert(g,general.reviewChannel||c.channel,{module:'Anti-Nuke',headline:response==='quarantined'?'Quarantined · '+(user?.username??e.executorId):'Security violation · '+(user?.username??e.executorId),member,user,reason:why,level:'critical',heat:Math.round(evaluation.heat)+'%',evidence:events.slice(0,8).map(x=>{const d=x.data;return (AuditLogEvent[d.action]??d.action)+' · '+(d.targetName||'')+' '+(d.target??'')+' <t:'+Math.floor(d.at/1000)+':R>'}),details:{'Response':response,'Permission repair':remediation,'Member DM':member?.user.bot?'Not applicable — bot':notified,'Action applied':c.autoQuarantine?response==='quarantined':null,'Dangerous roles removed':snapshot?.roles?.filter(x=>x.removed&&x.dangerous).length??0,'Remaining dangerous roles':snapshot?.remainingDangerousRoles?.length??'Unknown'}},{roles:general.moderatorRoles,requirePrivate:true,admission:general});
 });
}

export const backupCommand = command(
  'backup',
  'Owner only: capture a private role and channel metadata snapshot',
  [],
  async (i) => {
    const g = i.guild;
    assertOwner(g, i.user.id);
    await Promise.all([g.roles.fetch(), g.channels.fetch()]);
    const id = randomUUID();
    const data = {
      name: g.name,
      roles: g.roles.cache.map((r) => ({
        id: r.id,
        name: r.name,
        permissions: String(r.permissions.bitfield),
        color: r.color,
        position: r.position,
        managed: r.managed
      })),
      channels: g.channels.cache.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        parentId: c.parentId,
        position: c.position,
        overwrites: c.permissionOverwrites?.cache.map((x) => ({
          id: x.id,
          type: x.type,
          allow: String(x.allow.bitfield),
          deny: String(x.deny.bitfield)
        }))
      }))
    };
    await q('record.backups.create', [g.id, id, data, i.user.id]);
    await reply(
      i,
      'Snapshot ' +
        id +
        ' saved. Metadata snapshot; server owner can preview and restore selected names in the dashboard.'
    );
  },
  P.Administrator
);
