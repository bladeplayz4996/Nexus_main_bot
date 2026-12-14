import { getDatabase } from '../global_addons/db.js';
import { AppError } from '../global_addons/error_logger.js';
import {localToUtc} from './delivery.js';
import { config } from '../global_addons/config_service.js';

export function analyticsChannelAllowed(c,g,id){
 if(!id||!c.channelMode||c.channelMode==='all')return true;
 const ch=g.channels?.cache?.get(id),match=(c.analyticsChannels??[]).some(x=>x===id||x===ch?.parentId||x===ch?.parent?.parentId);
 return c.channelMode==='only'?match:!match;
}
export function analyticsEligible(c,g,kind,{member,bot,channel}={}){
 if(!c.enabled)return false;
 if(({messages:c.recordMessages,voice_minutes:c.recordVoice,joins:c.recordMembership,leaves:c.recordMembership})[kind]===false)return false;
 if(c.excludeBots!==false&&(bot||member?.user?.bot))return false;
 if(!analyticsChannelAllowed(c,g,channel))return false;
 if(!c.roleMode||c.roleMode==='all')return true;
 const match=(c.analyticsRoles??[]).some(r=>member?.roles?.cache?.has(r));
 return c.roleMode==='only'?match:!match;
}
const hourOf = (now) => new Date(Math.floor(now / 3600000) * 3600000);

export async function activity(
  g,
  kind,
  { user = '', channel = '', amount = 1, now = Date.now(), member, bot } = {}
) {
  const c = await config(g.id, 'analytics');
  if (!analyticsEligible(c,g,kind,{member:member??g.members?.cache?.get(user),bot,channel}))return;
  const hour = hourOf(now),
    expires = new Date(hour.getTime() + c.retentionDays * 86400000);
  await getDatabase()
    .collection('activity_metrics')
    .updateOne(
      { guild_id: g.id, kind, hour, user, channel },
      { $inc: { value: amount }, $set: { expires } },
      { upsert: true }
    );
}

export async function sampleVoice(g) {
  const c = await config(g.id, 'analytics');
  if (!c.enabled) {
    return;
  }
  const slot = Math.floor(Date.now() / 60000);
  if(c.recordMembership!==false&&Number.isSafeInteger(g.memberCount)){const hour=hourOf(Date.now());await getDatabase().collection('activity_member_counts').updateOne({guild_id:g.id,hour},{$setOnInsert:{count:g.memberCount,expires:new Date(+hour+c.retentionDays*86400000)}},{upsert:true});}
  if(c.recordVoice===false)return;
  for (const s of g.voiceStates.cache.values()) {
    if (!s.channelId || !s.member || !analyticsEligible(c,g,'voice_minutes',{member:s.member,channel:s.channelId})) {
      continue;
    }
    const inserted = await getDatabase()
      .collection('activity_voice_ticks')
      .updateOne(
        { guild_id: g.id, user: s.id, slot },
        { $setOnInsert: { expires: new Date(Date.now() + 2 * 86400000) } },
        { upsert: true }
      );
    if (inserted.upsertedCount) {
      await activity(g, 'voice_minutes', { user: s.id, channel: s.channelId, member:s.member });
    }
  }
}

export async function analyticsReport(g, from, to) {
  const c=await config(g.id,'analytics'),zone=c.timeZone??'UTC';
  const start = /^\d{4}-\d{2}-\d{2}$/.test(from)?localToUtc(from+'T00:00',zone):new Date(from),
    end = /^\d{4}-\d{2}-\d{2}$/.test(to)?localToUtc(to+'T00:00',zone):new Date(to);
  if (
    !Number.isFinite(+start) ||
    !Number.isFinite(+end) ||
    end <= start ||
    end - start > 366 * 86400000 ||
    end > Date.now() + 86400000
  ) {
    throw new AppError('Choose a valid range of up to 366 days');
  }
  const col=getDatabase().collection('activity_metrics');
  const previousStart=new Date(+start-(end-start));
  const records=await col.find({guild_id:g.id,hour:{$gte:previousStart,$lt:end}},{projection:{hour:1,kind:1,user:1,channel:1,value:1,_id:0}}).toArray();
  const snapshots=await getDatabase().collection('activity_member_counts').find({guild_id:g.id,hour:{$gte:start,$lt:end}},{projection:{hour:1,count:1,_id:0}}).sort({hour:1}).toArray();
  const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:c.timeZone??'UTC',year:'numeric',month:'2-digit',day:'2-digit'}),counts=new Map();
  for(const row of snapshots)counts.set(dateFormat.format(new Date(row.hour)),row.count);
  const eligible=records.filter(r=>analyticsChannelAllowed(c,g,r.channel));
  const result=summarizeAnalytics(eligible.filter(r=>+new Date(r.hour)>=+start),zone);
  const previous=summarizeAnalytics(eligible.filter(r=>+new Date(r.hour)<+start),zone);
  const memberName=id=>{const m=g.members?.cache?.get(id),u=m?.user??g.client?.users?.cache?.get(id);return {name:m?.displayName??u?.globalName??u?.username??('Member '+id.slice(-6)),avatar:u?.displayAvatarURL?.({size:64})??null}};
  return {...result,previousSummary:previous.summary,previousActiveDaily:previous.activeDaily,memberHistory:[...counts].map(([date,value])=>({date,value})),members:result.members.map(r=>({...r,...memberName(r._id.user)})),channels:result.channels.map(r=>({...r,name:g.channels?.cache?.get(r._id.channel)?.name??('Channel '+r._id.channel.slice(-6))})),memberCount:g.memberCount??null,from:start,to:end,timeZone:c.timeZone??'UTC'};
}

export function summarizeAnalytics(records,timeZone='UTC'){
 const d=new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',hourCycle:'h23'});
 const maps={daily:new Map(),channels:new Map(),members:new Map(),hours:new Map(),heatmap:new Map(),summary:new Map()};
 const active=new Set(),dailyUsers=new Map();
 const add=(group,key,n)=>{const k=JSON.stringify(key),m=maps[group];m.set(k,(m.get(k)??0)+n)};
 for(const r of records){
  const at=new Date(r.hour),n=Number(r.value),kind=r.kind;if(!Number.isFinite(+at)||!Number.isFinite(n)||n<0)continue;
  const p=Object.fromEntries(d.formatToParts(at).map(x=>[x.type,x.value])),date=p.year+'-'+p.month+'-'+p.day,hour=Number(p.hour),day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(p.weekday);
  add('daily',{date,kind},n);add('summary',kind,n);add('hours',{hour,kind},n);add('heatmap',{day,hour,kind},n);
  if(['messages','voice_minutes'].includes(kind)){
   if(r.channel)add('channels',{channel:r.channel,kind},n);
   if(r.user){add('members',{user:r.user,kind},n);active.add(r.user);if(!dailyUsers.has(date))dailyUsers.set(date,new Set());dailyUsers.get(date).add(r.user);}
  }
 }
 const result=Object.fromEntries(Object.entries(maps).map(([key,m])=>[key,[...m].map(([id,value])=>({_id:JSON.parse(id),value})).sort((a,b)=>key==='daily'?a._id.date.localeCompare(b._id.date):b.value-a.value)]));
 return {...result,active:active.size,activeDaily:[...dailyUsers].map(([date,users])=>({date,value:users.size}))};
}
