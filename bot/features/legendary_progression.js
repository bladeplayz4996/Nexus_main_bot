import {shouldAnnounce} from '../../shared/leveling_settings.js';
import { activityCoins } from './activity_rewards.js';
import { systemResponse } from '../global_addons/response_style.js';
import { queueActions } from './action_rules.js';
import { applyRewards, announceRoleReward } from './rank_rewards.js';
import { config } from '../global_addons/config_service.js';
import { q, getDatabase, tx } from '../global_addons/db.js';
import { roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { levelOf } from '../commands/leveling_cmds.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { send } from './automod_logs_feature.js';

export function eligible(c, member, channel) {
  return (
    (c.channelMode==='only'||!c.excludedChannels.includes(channel)) && (c.roleMode==='only'||!c.excludedRoles.some((r) => member.roles.cache.has(r)))
  );
}

export function xpEligible(c, member, channel) {
 const roles=c.excludedRoles.some(r=>member?.roles?.cache?.has(r)), channels=c.excludedChannels.includes(channel);
 return (c.roleMode==='only'?roles:!roles)&&(c.channelMode==='only'?channels:!channels);
}
export function voiceGain(c, random=Math.random){const min=c.voiceMin??-1,max=c.voiceMax??-1;return min>=0&&max>=min?min+Math.floor(random()*(max-min+1)):c.voiceXP;}
export function bonus(c, member, channel, gain) {
  return Math.floor(
    (gain *
      (c.bonusChannels.includes(channel) || c.bonusRoles.some((r) => member.roles.cache.has(r))
        ? c.multiplier
        : 100)) /
      100
  );
}

export async function award(g, m, channel, gain) {
  if (!gain) {
    return;
  }
  const c = await config(g.id, 'levels'),
    p = await config(g.id, 'engagement_plus');
  const row = await tx(async (query) => {
      const r = (await query('xp.add', [g.id, m.id, gain])).rows[0];
      if (p.enabled && p.periodRankings) {
        const now = new Date(),
          week = new Date(
            Date.UTC(
              now.getUTCFullYear(),
              now.getUTCMonth(),
              now.getUTCDate() - ((now.getUTCDay() + 6) % 7)
            )
          )
            .toISOString()
            .slice(0, 10);
        await query('xp.period_add', [g.id, m.id, 'weekly', week, gain]);
        await query('xp.period_add', [g.id, m.id, 'monthly', now.toISOString().slice(0, 7), gain]);
      }
      return r;
    }),
    level = levelOf(row.xp);
  if (level > levelOf(row.xp - gain)) {
    await queueActions(
      g,
      'level_up',
      m.user,
      { level, xp: row.xp, channel },
      m.id + ':level:' + level + ':' + row.xp
    ).catch(() => {});
    const rewards=await applyRewards(g,m,level);
    // Retain the original single reward for guilds that have not enabled the unified reward policy.
    if(!((p.enabled||c.rewardPolicyConfigured)&&p.rewardRules)&&c.rewardRole&&!m.roles.cache.has(c.rewardRole)&&level>=c.rewardLevel&&await roleSafeForAssignment(g,g.roles.cache.get(c.rewardRole))){
      await m.roles.add(c.rewardRole);rewards.push(c.rewardRole);await announceRoleReward(g,m,c.rewardRole,level);
    }
    await sendLevelAnnouncement(g,m,channel,c,p,level,row.xp,rewards);
  }
}

export async function sendLevelAnnouncement(g,m,channel,c,p,level,xp,rewards){
  if(!shouldAnnounce(c,level,rewards))return;
  try{
    const mode=c.announcementMode;
    const ch=mode==='dm'?await m.user.createDM():await g.channels.fetch(mode==='source'?channel:c.announce);
    if(!ch?.isSendable?.())return;
    const ctx=context(g,m.user,ch,{level,xp,'role.mention':rewards.map(id=>'<@&'+id+'>').join(', '),'role.name':rewards.map(id=>g.roles.cache.get(id)?.name||'').filter(Boolean).join(', ')});
    const payload=mode==='legacy'&&!p.enabled?systemResponse(m.user.username+' reached level '+level+'!',{tone:'celebration',title:'✦ Level up'}):await renderGuildMessage(mode==='legacy'?p.announcement:c.announcementMessage,ctx);
    let extra='';
    if(mode!=='legacy'&&c.announcementShowRewards&&rewards.length){
      const summary='Role rewards: '+rewards.map(id=>'<@&'+id+'>').join(', ');
      if(payload.flags!==32768&&String(payload.content||'').length+summary.length+1<=2000)payload.content=[payload.content,summary].filter(Boolean).join('\n');
      else extra=summary;
      // Reward labels should not ping the roles.
      payload.allowedMentions={...(payload.allowedMentions||{}),parse:(payload.allowedMentions?.parse||[]).filter(x=>x!=='roles')};
    }
    await ch.send(payload);
    if(extra)await ch.send({content:extra,allowedMentions:{parse:[]}});
  }catch(e){console.warn('Level announcement failed:',e.name);}
}

export async function voiceXP(client) {
  for (const g of client.guilds.cache.values()) {
    const c = await config(g.id, 'levels'),
      p = await config(g.id, 'engagement_plus');
    const money = await config(g.id, 'economy');
    if (money.enabled && money.voiceCoinsEnabled) {
      for (const v of g.voiceStates.cache.values()) {
        const m = v.member;
        if (!m || m.user.bot || !v.channel || v.selfDeaf || v.deaf || v.selfMute || v.mute ||
            v.channelId === g.afkChannelId || !eligible(p, m, v.channelId) || money.voiceExcludedChannels.includes(v.channelId) || money.voiceExcludedRoles.some(r=>m.roles.cache.has(r)) ||
            v.channel.members.filter(x => !x.user.bot && !x.voice.selfDeaf && !x.voice.selfMute && !x.voice.deaf && !x.voice.mute).size < money.voiceCoinMinimum) continue;
        const minute = Math.floor(Date.now() / 60000);
        await activityCoins(g.id, m.id, 'voice', 'voice:' + minute, money.voiceCoins, money.voiceCoinInterval, {channel:v.channelId})
          .catch(error => console.error('Voice coin reward failed:', error.name));
      }
    }
    if (!c.enabled || !p.enabled || p.voiceEnabled===false || (p.voiceMax<0&&!p.voiceXP)) {
      continue;
    }
    for (const v of g.voiceStates.cache.values()) {
      const m = v.member;
      if (
        !m ||
        m.user.bot ||
        !v.channel ||
        (p.voiceSkipDeaf && (v.selfDeaf || v.deaf)) ||
        (p.voiceSkipMuted && (v.selfMute || v.mute)) ||
        (p.voiceSkipAfk && v.channelId === g.afkChannelId) ||
        v.channel.members.filter(x => !x.user.bot && (!p.voiceSkipDeaf || !(x.voice.selfDeaf || x.voice.deaf)) && (!p.voiceSkipMuted || !(x.voice.selfMute || x.voice.mute))).size < Math.max(2,p.voiceMinimum) ||
        !xpEligible(p, m, v.channelId)
      ) {
        continue;
      }
      const interval = Math.floor(Date.now() / 60000);
      const result = await getDatabase()
        .collection('voice_xp_ticks')
        .updateOne(
          { guild_id: g.id, user_id: m.id, minute: interval },
          { $setOnInsert: { expires: new Date(Date.now() + 86400000) } },
          { upsert: true }
        );
      if (result.upsertedCount) {
        const gain=bonus(p,m,v.channelId,voiceGain(p));
        if(gain&&p.voiceMode==='separate'){const col=getDatabase().collection('voice_xp_accounts'),filter={guild_id:g.id,user_id:m.id};await col.updateOne(filter,{$inc:{xp:gain}},{upsert:true});const xp=(await col.findOne(filter))?.xp??0;if(levelOf(xp)>levelOf(xp-gain)){const level=levelOf(xp);const rewards=await applyRewards(g,m,level,'voice');if(c.announcementMode!=='legacy')await sendLevelAnnouncement(g,m,v.channelId,c,p,level,xp,rewards);}}
        else await award(g,m,v.channelId,gain);
      }
    }
  }
}

export async function resetMemberXP(g,user){
 const c=await config(g.id,'levels');if(!c.resetOnLeave)return;
 const db=getDatabase(),filter={guild_id:g.id,user_id:user};
 await Promise.all(['xp_accounts','xp_periods','voice_xp_accounts'].map(name=>db.collection(name).deleteMany(filter)));
 await db.collection('records').deleteMany({guild_id:g.id,kind:'level_entitlement','data.member':user});
}
