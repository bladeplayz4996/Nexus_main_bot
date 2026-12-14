import { ActivityType } from 'discord.js';
import { getDatabase } from '../global_addons/db.js';
import { AppError } from '../global_addons/error_logger.js';

export const presenceDefaults = {
  status: 'online',
  activity: 'Watching',
  messages: [
    '/help · NEXUS',
    '{server_count} communities · {user_count} members'
  ],
  interval: 120
};

export function isOwner(id) {
  return (
    typeof id === 'string' &&
    (process.env.BOT_OWNER_IDS ?? '')
      .split(',')
      .map((x) => x.trim())
      .includes(id)
  );
}

export function validatePresence(v) {
  if (
    !v ||
    Object.keys(v).some((k) => !Object.hasOwn(presenceDefaults, k)) ||
    !['online', 'idle', 'dnd', 'invisible'].includes(v.status) ||
    !['Playing', 'Watching', 'Listening', 'Competing'].includes(v.activity) ||
    !Array.isArray(v.messages) ||
    v.messages.length < 1 ||
    v.messages.length > 10 ||
    v.messages.some((x) => typeof x !== 'string' || !x.trim() || x.length > 100) ||
    !Number.isInteger(v.interval) ||
    v.interval < 60 ||
    v.interval > 3600
  ) {
    throw new AppError('Invalid presence: 1–10 messages, 1–100 characters each, 60–3600 seconds');
  }
  return v;
}

export async function getPresence() {
  const x = await getDatabase().collection('global_settings').findOne({ _id: 'presence' });
  return { revision: x?.revision ?? 0, value: { ...presenceDefaults, ...x?.value } };
}

export async function setPresence(actor, value, revision) {
  if (!isOwner(actor)) {
    throw new AppError('Bot owner required', 403);
  }
  validatePresence(value);
  if (!Number.isSafeInteger(revision) || revision < 0) {
    throw new AppError('Invalid revision');
  }
  let r;
  try {
    r = await getDatabase()
      .collection('global_settings')
      .findOneAndUpdate(
        { _id: 'presence', revision },
        { $set: { value, actor, updatedAt: new Date() }, $inc: { revision: 1 } },
        { upsert: revision === 0, returnDocument: 'after' }
      );
  } catch (e) {
    if (e.code === 11000) {
      throw new AppError('Revision conflict', 409);
    }
    throw e;
  }
  if (!r) {
    throw new AppError('Revision conflict', 409);
  }
  return { value: r.value, revision: r.revision };
}

let lastRevision=-1,lastTime=0,cursor=0,running=Promise.resolve(),lastDispatch=null;
export const presenceState=()=>lastDispatch;
export function presencePayload(client,value,index=0){
  const count=client.guilds.cache.reduce((n,g)=>n+(Number(g.memberCount)||0),0);
  const name=value.messages[index%value.messages.length]
    .replaceAll('{server_count}',String(client.guilds.cache.size))
    .replaceAll('{user_count}',String(count)).slice(0,128);
  return {status:value.status,afk:false,activities:[{name,type:ActivityType[value.activity]}]};
}
export function presenceTick(client,{force=false}={}){
  // Serialize ticks and dashboard updates, including reconnect requests.
  const next=running.catch(()=>{}).then(async()=>{
    if(!client.isReady())return {sent:false,reason:'Gateway is not connected'};
    const {revision,value}=await getPresence();
    const now=Date.now();
    if(!force&&revision===lastRevision&&now-lastTime<value.interval*1000)return {sent:false,reason:'No update due'};
    // Discord permits only five presence updates per 20 seconds. The periodic
    // tick retries saved revisions that arrive during this cooldown.
    if(now-lastTime<5000){if(force)lastRevision=-1;return {sent:false,reason:'Saved; gateway update will be retried shortly'};}
    if(revision!==lastRevision)cursor=0;
    const payload=presencePayload(client,value,cursor);
    client.user.setPresence(payload);
    cursor++;lastRevision=revision;lastTime=now;
    lastDispatch={revision,status:payload.status,activity:payload.activities[0].name,at:new Date(now).toISOString()};
    return {sent:true,...lastDispatch};
  });
  running=next;
  return next;
}
