import {raidCreditPaused,raidAttribution} from './raid_response.js';
import {inviteDefaults,renderInviteText} from '../../shared/invite_settings.js';
import {inviterCounts} from './invite_analytics.js';
import { command, user, target, reply } from '../commands/common.js';
import { AuditLogEvent, PermissionFlagsBits as P } from 'discord.js';
import { config } from '../global_addons/config_service.js';
import { getDatabase, q } from '../global_addons/db.js';
import { deliverPayload } from './delivery.js';
import { auditColors } from '../../shared/log_design.js';

export function inviteAuditPayload(member, record, {valid,suspicious,departure}={}) {
  const leaving=departure!==undefined;
  const type=record.type??'unknown';
  const title=leaving?'Tracked member left':type==='invite'&&record.inviter?'Member invited':type==='vanity'?'Joined via vanity invite':type==='bot'?'Bot joined':'Invite source unknown';
  const lines=['**Member:** <@'+member.id+'>','**ID:** `'+member.id+'`'];
  if(record.inviter)lines.push('**Inviter:** <@'+record.inviter+'>');
  if(record.code)lines.push('**Invite code:** `'+String(record.code).replaceAll('`','')+'`');
  if(valid!==undefined)lines.push('**Valid active referrals:** '+valid);
  if(suspicious)lines.push('**Attribution:** Suspected / excluded from valid referrals');
  if(leaving)lines.push('**Departure:** '+({kick:'Kicked',ban:'Banned'}[departure]??'Reason unavailable'));
  const url=member.user?.displayAvatarURL?.();
  return {embeds:[{title,description:'> '+lines.join('\n> '),color:leaving?auditColors.destructive:type==='unknown'?auditColors.unknown:auditColors.success,
    ...(url?{thumbnail:{url}}:{}),footer:{text:'NEXUS Invite Tracker'},timestamp:new Date().toISOString()}],allowedMentions:{parse:[],repliedUser:false}};
}

const snapshots = new Map();
const queues = new Map();
const pending = new Map();
const recentDepartures = new Map();
const day = 86400000;

function serial(guildId, task) {
  const previous = queues.get(guildId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  queues.set(guildId, next);
  return next.finally(() => {
    if (queues.get(guildId) === next) queues.delete(guildId);
  });
}

async function readSnapshot(g) {
  if (!g.members.me?.permissions.has(P.ManageGuild))
    throw new Error('Manage Server permission needed');
  const invites = await g.invites.fetch({ cache: false });
  const codes = new Map(
    [...invites.values()].map((invite) => [
      invite.code,
      {
        uses: Number.isInteger(invite.uses) ? invite.uses : null,
        inviter: invite.inviterId ?? invite.inviter?.id ?? null,
        channel: invite.channelId ?? null,
      },
    ]),
  );
  let vanity = null;
  if (g.vanityURLCode) {
    try {
      const data = await g.fetchVanityData();
      if (Number.isInteger(data.uses)) vanity = { code: data.code, uses: data.uses };
    } catch {}
  }
  return {
    codes,
    vanity,
    vanityUnavailable: Boolean(g.vanityURLCode && !vanity),
    capturedAt: new Date(),
  };
}

export function inferInvite(previous, current, ambiguous = false) {
  const unknown = { type: 'unknown', code: null, inviter: null };
  if (!previous || !current || ambiguous || previous.vanityUnavailable || current.vanityUnavailable)
    return unknown;
  const differences = [];
  for (const [code, invite] of current.codes) {
    const before = previous.codes.get(code);
    // New links can have pre-existing uses when create events were missed.
    if (!before || before.uses == null || invite.uses == null) {
      if (invite.uses > 0 || invite.uses == null) return unknown;
      continue;
    }
    if (invite.uses > before.uses)
      differences.push({
        type: 'invite',
        code,
        inviter: invite.inviter,
        delta: invite.uses - before.uses,
      });
    if (invite.uses < before.uses) return unknown;
  }
  // Deleted/exhausted links cannot be reliably distinguished from the join.
  if ([...previous.codes.keys()].some((code) => !current.codes.has(code))) return unknown;
  if (current.vanity && previous.vanity && current.vanity.code === previous.vanity.code) {
    if (current.vanity.uses > previous.vanity.uses)
      differences.push({
        type: 'vanity',
        code: current.vanity.code,
        inviter: null,
        delta: current.vanity.uses - previous.vanity.uses,
      });
    if (current.vanity.uses < previous.vanity.uses) return unknown;
  } else if (current.vanity || previous.vanity) {
    return unknown;
  }
  if (differences.length !== 1 || differences[0].delta !== 1) return unknown;
  const { type, code, inviter } = differences[0];
  return { type, code, inviter };
}

async function capture(g) {
  try {
    const next = await readSnapshot(g);
    snapshots.set(g.id, { snapshot: next, status: 'ready', error: '' });
    return next;
  } catch(error) {
    snapshots.set(g.id, {
      snapshot: null,
      status: !g.members.me?.permissions.has(P.ManageGuild)||[50001,50013].includes(Number(error?.code))?'no-perms':'unavailable',
      error: 'Invite counts unavailable. Check Manage Server and channel invite visibility.',
    });
    return null;
  }
}

export function forgetInvites(guildId) {
  snapshots.delete(guildId);
}

export async function refreshInviteSnapshot(g) {
  return serial(g.id, async () => {
    const c = await config(g.id, 'invite_tracker');
    if (!c.enabled&&!(await config(g.id,'anti_raid')).enabled) {
      forgetInvites(g.id);
      return false;
    }
    return !!(await capture(g));
  });
}

// Join attribution is intentionally conservative: overlapping joins and missing
// counters are stored as unknown rather than guessing who invited someone.
export async function inviteJoin(m) {
  const guild = m.guild,
    id = guild.id;
  pending.set(id, (pending.get(id) ?? 0) + 1);
  try {
    return await serial(id, async () => {
      const c = await config(id, 'invite_tracker');
      if (!c.enabled) {
        if(!(await config(id,'anti_raid')).enabled){forgetInvites(id);return;}
        const old=snapshots.get(id)?.snapshot,next=await capture(guild);
        await raidAttribution(m,m.user.bot?{type:'bot'}:inferInvite(old,next,pending.get(id)>1)).catch(()=>{});return;
      }
      const col = getDatabase().collection('invite_joins');
      const joinedAt = new Date(m.joinedTimestamp ?? Date.now());
      const filter = { guild_id: id, user_id: m.id, joinedAt };
      if (await col.findOne(filter)) return;
      const old = snapshots.get(id)?.snapshot;
      const next = await capture(guild);
      const found = m.user.bot
        ? { type: 'bot', inviter: null, code: null }
        : snapshots.get(id)?.status==='no-perms'?{type:'no-perms',inviter:null,code:null}:inferInvite(old, next, pending.get(id) > 1);
      const rejoin = !!(await col.findOne({
        guild_id: id,
        user_id: m.id,
        joinedAt: { $lt: joinedAt },
      }));
      // A new membership proves that an older membership ended, even if the
      // bot was offline. Do not invent its actual departure date.
      await col.updateMany(
        { guild_id: id, user_id: m.id, joinedAt: { $lt: joinedAt }, leftAt: null },
        {
          $set: {
            leftAt: joinedAt,
            departure: 'unknown_offline',

          },
        },
      );
      const suspicious =
        found.type==='invite' &&
        ((c.fakeAge > 0 && Date.now() - m.user.createdTimestamp < c.fakeAge * day) ||
          found.inviter === m.id ||
          (c.excludeRejoins && rejoin));
      const label = found.code
        ? (await q('record.list', [id, 'invite_labels'])).rows.find(
            (r) => r.data.code === found.code,
          )?.data
        : null;
      let excluded=!!found.inviter&&c.inviteBlacklist?.includes(found.inviter);
      if(found.inviter&&c.roleBlacklist?.length){const inviter=await guild.members.fetch(found.inviter).catch(()=>null);if(!inviter||c.roleBlacklist.some(r=>inviter.roles.cache.has(r)))excluded=true;}
      const raidExcluded=await raidCreditPaused(m);
      const record={...found,rejoin,suspicious,excluded:!!excluded||raidExcluded,raidExcluded,label:label?.name||null,distributionLabel:label?.source||null,accountCreatedAt:new Date(m.user.createdTimestamp),joinedAt,leftAt:null,departure:null,uses:found.type==='vanity'?next?.vanity?.uses:next?.codes?.get(found.code)?.uses};
      const result = await col.updateOne(
        filter,
        {
          $setOnInsert: record,
        },{upsert:true}
      );
      await raidAttribution(m,record).catch(()=>{});
      if(result.upsertedCount&&c.joinEnabled&&c.joinChannel)await sendInviteMessage(m,record,c,'join').catch(()=>{});
    });
  } finally {
    const remainder = (pending.get(id) ?? 1) - 1;
    if (remainder) pending.set(id, remainder);
    else pending.delete(id);
  }
}

export async function inviteLeave(m) {
  return serial(m.guild.id, async () => {
    const c = await config(m.guild.id, 'invite_tracker');
    if (!c.enabled) return;
    const now = new Date(),
      key = m.guild.id + ':' + m.id;
    const audit = recentDepartures.get(key);
    const departure = audit && Math.abs(+now - audit.time) < 15000 ? audit.kind : 'unknown';
    recentDepartures.delete(key);
    const col = getDatabase().collection('invite_joins');
    const result = await col.findOneAndUpdate(
      { guild_id: m.guild.id, user_id: m.id, leftAt: null },
      {
        $set: {
          leftAt: now,
          departure,

        },
      },
      { sort: { joinedAt: -1 }, returnDocument: 'after' },
    );
    if (!result) {
      if (
        await col.findOne({
          guild_id: m.guild.id,
          user_id: m.id,
          leftAt: { $gte: new Date(+now - 15000), $lte: now },
        })
      )
        return;
      // A leave before tracking began is still observable, but no attribution
      // or original join date is fabricated.
      await col.updateOne(
        { guild_id: m.guild.id, user_id: m.id, joinedAt: null },
        {
          $set: {
            type: 'unknown',
            inviter: null,
            code: null,
            leftAt: now,
            departure,
  
          },
        },
        { upsert: true },
      );
    }
    if(c.leaveEnabled&&c.leaveChannel)await sendInviteMessage(m,result??{type:m.user.bot?'bot':'unknown'},c,'leave').catch(()=>{});
  });
}

export async function inviteAudit(entry, guild) {
  if (
    ![AuditLogEvent.MemberKick, AuditLogEvent.MemberBanAdd].includes(entry.action) ||
    !entry.targetId
  )
    return;
  if (!(await config(guild.id, 'invite_tracker')).enabled) return;
  const kind = entry.action === AuditLogEvent.MemberKick ? 'kick' : 'ban';
  const time = entry.createdTimestamp ?? Date.now();
  if (Math.abs(Date.now() - time) > 15000) return;
  const key = guild.id + ':' + entry.targetId;
  if (recentDepartures.size >= 2000) recentDepartures.delete(recentDepartures.keys().next().value);
  recentDepartures.set(key, { kind, time });
  await getDatabase()
    .collection('invite_joins')
    .updateOne(
      {
        guild_id: guild.id,
        user_id: entry.targetId,
        leftAt: { $gte: new Date(time - 15000), $lte: new Date(time + 15000) },
      },
      { $set: { departure: kind } },
    );
}

// A newly created zero-use link can extend the baseline; a used exhausted
// invite can disappear before the member event, so invalidate the baseline
// rather than wrongly crediting another inviter.
export async function inviteChanged(invite, deleted = false) {
  if (invite.guild)
    await serial(invite.guild.id, async () => {
      const c=await config(invite.guild.id,'invite_tracker');
      if(c.enabled&&c.inviteLogChannel&&(deleted?c.logInviteDelete:c.logInviteCreate))await sendInviteChange(invite,deleted,c).catch(()=>{});
      const state = snapshots.get(invite.guild.id);
      if (!state?.snapshot) return;
      if (!deleted && !state.snapshot.codes.has(invite.code) && Number(invite.uses ?? 0) === 0) {
        state.snapshot.codes.set(invite.code, {
          uses: 0,
          inviter: invite.inviterId ?? invite.inviter?.id ?? null,
          channel: invite.channelId ?? null,
        });
      } else if (deleted)
        snapshots.set(invite.guild.id, { ...state, snapshot: null, status: 'refresh required' });
    });
}

export async function inviteReport(guildId, { page = 0, member = '' } = {}) {
  const col = getDatabase().collection('invite_joins');
  const state = snapshots.get(guildId);
  const stats = await col
    .aggregate([
      { $match: { guild_id: guildId, inviter: { $type: 'string' }, type: 'invite' } },
      {
        $group: {
          _id: '$inviter',
          joins: { $sum: 1 },
          left: { $sum: { $cond: [{ $ne: ['$leftAt', null] }, 1, 0] } },
          suspected: { $sum: { $cond: ['$suspicious', 1, 0] } },
          validActive: {
            $sum: {
              $cond: [{ $and: [{ $eq: ['$leftAt', null] }, { $ne: ['$suspicious', true] }] }, 1, 0],
            },
          },
        },
      },
      { $sort: { validActive: -1, _id: 1 } },
      { $limit: 100 },
      { $project: { _id: 0, inviter: '$_id', joins: 1, left: 1, suspected: 1, validActive: 1 } },
    ])
    .toArray();
  const totals = await col
    .aggregate([
      { $match: { guild_id: guildId } },
      {
        $group: {
          _id: '$type',
          joins: { $sum: { $cond: [{ $ne: ['$joinedAt', null] }, 1, 0] } },
          departures: { $sum: { $cond: [{ $ne: ['$leftAt', null] }, 1, 0] } },
        },
      },
    ])
    .toArray();
  const filter = {
    guild_id: guildId,
    ...(member ? { $or: [{ user_id: member }, { inviter: member }] } : {}),
  };
  const history = await col
    .find(filter, { projection: { _id: 0, expires: 0 } })
    .sort({ joinedAt: -1, _id: -1 })
    .skip(page * 100)
    .limit(101)
    .toArray();
  return {
    page,
    hasMore: history.length > 100,
    status: state?.status ?? 'not initialized',
    error: state?.error ?? '',
    capturedAt: state?.snapshot?.capturedAt ?? null,
    codes: [...(state?.snapshot?.codes ?? [])].map(([code, d]) => ({ code, ...d })).slice(0, 250),
    totals,
    stats,
    history: history.slice(0, 100),
  };
}

export const inviteCommand = command(
  'invites',
  'View a member’s tracked invite joins, departures and valid active referrals',
  [user('user', false)],
  async (i) => {
    const u = target(i);
    const r=await inviterCounts(i.guildId,u.id);
    return reply(i, {
      embeds: [
        {
          title: '✦ Invite statistics',
          description: '<@' + u.id + '> · observed retained history',
          color: 0x378bff,
          thumbnail: { url: u.displayAvatarURL() },
          fields: [
            { name: 'Tracked joins', value: String(r.joins), inline: true },
            { name: 'Departures', value: String(r.left), inline: true },
            { name: 'Excluded / suspected', value: String(r.fake), inline: true },
            { name: 'Total invites', value: String(r.total) },
          ],
          footer: { text: 'NEXUS · Unknown or ambiguous invites are not credited' },
        },
      ],
    });
  },
  0n,
  'invite_tracker',
);


const clean=v=>String(v??'Unknown').replace(/<@!?\d+>|<@&\d+>|@(everyone|here)/gi,'[mention]').slice(0,150);
const stamp=(v,style='F')=>v&&Number.isFinite(+new Date(v))?'<t:'+Math.floor(+new Date(v)/1000)+':'+style+'>':'Unknown';
const ordinal=n=>n+((n%100>=11&&n%100<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]??'th'));
export async function inviteMessagePayload(member,record,c,mode){
 const guild=member.guild,joining=mode==='join',type=record.type==='invite'&&record.inviter?'normal':['vanity','bot','no-perms'].includes(record.type)?record.type:'unknown';
 const user=member.user,inviter=record.inviter?guild.client.users.cache.get(record.inviter)??await guild.client.users.fetch(record.inviter).catch(()=>null):null;
 const stats=await inviterCounts(guild.id,record.inviter),col=getDatabase().collection('invite_joins');
 const joins=await col.countDocuments({guild_id:guild.id,user_id:member.id,joinedAt:{$ne:null}}),leaves=await col.countDocuments({guild_id:guild.id,user_id:member.id,leftAt:{$ne:null}});
 const name=clean(user.username),inviterName=clean(inviter?.username),allowed=joining?member.id:record.inviter;
 const values={'member.name':name,'member.mention':joining?'<@'+member.id+'>':name,'member.id':member.id,'member.avatar':user.displayAvatarURL?.()??'Unknown','member.discriminator':user.discriminator??'0','member.created':stamp(user.createdTimestamp),'member.createdAgo':stamp(user.createdTimestamp,'R'),'member.joined':stamp(record.joinedAt),'member.joinedAgo':stamp(record.joinedAt,'R'),'member.joinCount':joins,'member.leaveCount':leaves,'inviter.name':inviterName,'inviter.mention':!joining&&record.inviter?'<@'+record.inviter+'>':inviterName,'inviter.id':record.inviter??'Unknown','inviter.avatar':inviter?.displayAvatarURL?.()??'Unknown','inviter.discriminator':inviter?.discriminator??'Unknown','inviter.invites':stats.total,'inviter.regular':stats.joins,'inviter.left':stats.left,'inviter.fake':stats.fake,'inviter.bonus':stats.bonus,'invite.code':record.code??'Unknown','invite.url':record.code?'https://discord.gg/'+record.code:'Unknown','invite.uses':record.uses??'Unknown','invite.label':record.label??record.code??'Unknown','invite.type':type,'invite.fake':record.suspicious?'Yes':'No','invite.rejoin':record.rejoin?'Yes':'No','server.name':clean(guild.name),'server.icon':guild.iconURL?.()??'Unknown','server.count':guild.memberCount,'server.countOrdinal':ordinal(guild.memberCount)};
 const override=['normal','vanity'].includes(type)?c[mode+'Labels']?.find(r=>r.code===record.code)?.message:null;
 const template=override??c[mode+'Messages']?.[type]??inviteDefaults[mode][type];
 // Restrict both substituted and literal mentions. No roles/everyone pings.
 const content=renderInviteText(template,values).replace(/<@!?(\d+)>/g,(m,id)=>id===allowed?m:id===member.id?name:id===record.inviter?inviterName:'[mention]').replace(/<@&\d+>|@(everyone|here)/gi,'[mention]');
 return {content:content||'Member '+(joining?'joined':'left'),allowedMentions:{parse:[],users:allowed?[allowed]:[],repliedUser:false}};
}
async function sendInviteMessage(member,record,c,mode){
 const payload=await inviteMessagePayload(member,record,c,mode);
 const message=await deliverPayload(member.guild,{channel:c[mode+'Channel'],delivery:'bot'},payload);
 if(mode==='join'&&c.joinEmoji)await message?.react(c.joinEmoji).catch(()=>{});
}
async function sendInviteChange(invite,deleted,c){
 const g=invite.guild;
 let actor=null;
 if(deleted&&g.members.me?.permissions.has(P.ViewAuditLog)){
  const audit=await g.fetchAuditLogs({type:AuditLogEvent.InviteDelete,limit:8}).catch(()=>null);
  const entry=audit&&[...audit.entries.values()].find(e=>Date.now()-e.createdTimestamp<15000&& (e.target?.code===invite.code||e.changes?.some(ch=>ch.key==='code'&&(ch.old===invite.code||ch.oldValue===invite.code))));
  actor=entry?.executor?.username??entry?.executorId??null;
 }
 const fields=[{name:'Code',value:String(invite.code)},{name:'Channel',value:invite.channelId?'<#'+invite.channelId+'>':'Unknown'},{name:'Creator',value:clean(invite.inviter?.username??invite.inviterId)},{name:'Uses',value:String(invite.uses??'Unknown')},{name:'Expiry',value:invite.expiresTimestamp?stamp(invite.expiresTimestamp):invite.maxAge===0?'Never':'Unknown'}];
 if(deleted)fields.push({name:'Deleted by',value:clean(actor)});
 await deliverPayload(g,{channel:c.inviteLogChannel,delivery:'bot'},{embeds:[{title:deleted?'Invite deleted':'Invite created',color:deleted?auditColors.destructive:auditColors.success,fields,timestamp:new Date().toISOString()}],allowedMentions:{parse:[]}});
}
