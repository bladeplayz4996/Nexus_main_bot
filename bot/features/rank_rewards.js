import {newRewardRows} from '../../shared/leveling_settings.js';
import {cardFile,sendMemberMessage} from './messaging_events_feature.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { q, tx, audit, getDatabase } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { roleSafe, reservedDashboardRoles } from '../global_addons/permission_guard.js';
import { reply, requireThat, text } from '../commands/common.js';
import { levelOf } from '../commands/leveling_cmds.js';

export async function announceRoleReward(g,m,roleId,level) {
  const settings=await config(g.id,'role_reward');
  const ch=g.channels.cache.get(settings.channel);
  if(!settings.enabled||!ch?.isTextBased()||(settings.skipBots&&m.user.bot))return;
  try {await sendMemberMessage(ch,settings.message,context(g,m.user,ch,{level,'role.name':g.roles.cache.get(roleId)?.name,'role.mention':'<@&'+roleId+'>'}),settings.image?await cardFile(g,m.user,settings,{level,'role.name':g.roles.cache.get(roleId)?.name,'role.mention':'<@&'+roleId+'>'}):null,settings.imagePlacement);} catch {await audit(g.id,m.id,'level.reward.announcement_failed',{role:roleId,level});}
}
export async function applyRewards(g, m, level, track='message') {
  const c = await config(g.id, 'engagement_plus');
  const legacy=await config(g.id,'levels');
  if (!c.rewardRules || !(c.enabled||legacy.rewardPolicyConfigured)) return [];
  const granted=[];
  const reserved = await reservedDashboardRoles(g.id);
  const all=newRewardRows((await q('record.list',[g.id,'level_rewards'])).rows,legacy).map(r=>({...r,track:'message'}));
  const separate=c.enabled&&c.voiceMode==='separate';
  if(separate)all.push(...(await q('record.list',[g.id,'voice_level_rewards'])).rows.map(r=>({...r,track:'voice'})));
  const levels={message:level,voice:0};
  if(separate){
   if(track==='voice'){levels.voice=level;levels.message=levelOf((await q('xp.get',[g.id,m.id])).rows[0]?.xp??0)}
   else levels.voice=levelOf((await getDatabase().collection('voice_xp_accounts').findOne({guild_id:g.id,user_id:m.id}))?.xp??0);
  }
  const safe=r=>roleSafe(g,g.roles.cache.get(r.data.role))&&!reserved.has(r.data.role);
  for(const r of all)if(r.data.level<=levels[r.track]&&!safe(r))await audit(g.id,m.id,'level.reward.restricted',{role:r.data.role,level:levels[r.track]});
  const rows=all.filter(safe).sort((a,b)=>b.data.level-a.data.level),desired=new Set();
  for(const type of ['message','voice']){
   const qualified=rows.filter(r=>r.track===type&&r.data.level<=levels[type]);
   for(const r of (c.stackRewards?qualified:qualified.filter(r=>r.data.level===qualified[0]?.data.level)))desired.add(r.data.role);
  }
  const processed=new Set();
  for (const r of rows) {
    if(processed.has(r.data.role))continue;processed.add(r.data.role);
    const rid = r.data.role,
      key = m.id + ':' + rid,
      owned = (await q('record.get', [g.id, 'level_entitlement', key])).rows[0];
    if (desired.has(rid) && !m.roles.cache.has(rid)) {
      try {
        await m.roles.add(rid);
      } catch {
        await audit(g.id, m.id, 'level.reward.failed', { role: rid, level });
        continue;
      }
      granted.push(rid);
      await announceRoleReward(g,m,rid,level);
      if (!owned) {
        await q('record.create', [
          g.id,
          'level_entitlement',
          key,
          JSON.stringify({ member: m.id, role: rid }),
          m.id
        ]);
      }
    } else if (!desired.has(rid) && owned && (rows.some(x=>x.data.role===rid&&x.data.level<=levels[x.track]) || c.removeRewardsOnLevelDown!==false)) {
      if (m.roles.cache.has(rid)) {
        try {
          await m.roles.remove(rid);
        } catch {
          await audit(g.id, m.id, 'level.reward.failed', { role: rid, level });
          continue;
        }
      }
      await q('record.version_delete', [g.id, 'level_entitlement', key, owned.revision]);
    }
  }
  return granted;
}

export async function rankExtra(i, op) {
  const g = i.guildId,
    u = i.user.id,
    c = await config(g, 'engagement_plus'),
    l = await config(g, 'levels');
  requireThat(c.enabled && l.enabled, 'Progression disabled');
  const record = (await q('record.get', [g, 'prestige', u])).rows[0];
  if (op === 'profile') {
    const xp = (await q('xp.get', [g, u])).rows[0]?.xp ?? 0;
    return reply(
      i,
      'Level ' + levelOf(xp) + ' · ' + xp + ' XP · prestige ' + (record?.data.count ?? 0)
    );
  }
  requireThat(c.prestigeLevel > 0, 'Prestige disabled');
  const count = await tx(async (query) => {
    await query('guild.transaction_lock', [g]);
    const xp = (await query('xp.get', [g, u])).rows[0]?.xp ?? 0;
    requireThat(
      levelOf(xp) >= c.prestigeLevel,
      'Reach level ' + c.prestigeLevel + ' before prestige'
    );
    const old = (await query('record.get', [g, 'prestige', u])).rows[0],
      count = (old?.data.count ?? 0) + 1;
    await query('xp.adjust', [g, u, 0, true]);
    if (old) {
      await query('record.version_update', [
        g,
        'prestige',
        u,
        JSON.stringify({ count }),
        u,
        old.revision
      ]);
    } else {
      await query('record.create', [g, 'prestige', u, JSON.stringify({ count }), u]);
    }
    await audit(g, u, 'prestige', { count }, query);
    return count;
  });
  await applyRewards(i.guild, i.member, 0);
  return reply(
    i,
    'Prestige ' + count + ' reached! Current level reset to 0; historical period XP preserved.'
  );
}
