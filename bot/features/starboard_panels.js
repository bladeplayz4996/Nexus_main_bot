import {q} from '../global_addons/db.js';
import {context} from '../global_addons/variable_parser.js';
import {renderGuildMessage} from '../global_addons/template_service.js';
import {countStars,emojiKey,panelDefaults,scopeAllows} from '../../shared/engagement_panel_settings.js';
import {PermissionFlagsBits as P} from 'discord.js';
import {logError} from '../global_addons/error_logger.js';
const locks=new Map();
const list=async(g,k)=>(await q('record.list',[g.id,k])).rows;
const keyOf=r=>r.emoji.id??r.emoji.name;
async function votes(m,d){
 const data=[];
 for(const r of m.reactions.cache.values()){
  const emoji=keyOf(r);if(d.emojis.length&&!d.emojis.some(e=>emojiKey(e)===emoji))continue;
  let after;
  while(true){const batch=await r.users.fetch({limit:100,...(after?{after}:{})});for(const u of batch.values())data.push({user:u.id,bot:u.bot,emoji});if(batch.size<100)break;const next=batch.lastKey();if(next===after)break;after=next;}
 }
 return data;
}
async function update(g,board,m,actor){
 const d=panelDefaults('starboard_panels',board.data),id=board.id+':'+m.id;
 const old=(await q('record.get',[g.id,'starboard',id])).rows[0];
 const dest=await g.channels.fetch(d.channel).catch(()=>null);
 // Deliberately only repost messages visible to everyone; never broaden a private source's audience.
 if(!dest?.isSendable()||m.channel.nsfw||m.channel.isThread()||!m.channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)||m.channelId===dest.id)return;
 if(m.author.bot&&d.skipBots)return;
 const member=m.member??await g.members.fetch(m.author.id).catch(()=>null);
 if(!member||!scopeAllows(d.roleMode,d.roles,[...member.roles.cache.keys()])||!scopeAllows(d.channelMode,d.channels,[m.channelId,m.channel.parentId]))return;
 const age=(Date.now()-m.createdTimestamp)/60000;
 if(d.maxAge&&age>d.maxAge)return;
 if(age<d.minAge){
  const pending=(await q('record.get',[g.id,'starboard_pending',id])).rows[0];
  if(!pending)await q('record.create',[g.id,'starboard_pending',id,JSON.stringify({board:board.id,source:m.channelId,sourceMessage:m.id,due:m.createdTimestamp+d.minAge*60000}),actor]);
  return;
 }
 const oldDest=old&&old.data.channel!==dest.id?await g.channels.fetch(old.data.channel).catch(()=>null):dest;
 let repost=old?await oldDest?.messages?.fetch(old.data.message).catch(e=>{if(e.code===10008)return null;throw e}):null;
 if(repost?.channelId!==dest.id&&repost){await repost.delete();repost=null;}
 const count=countStars([...(await votes(m,d)),...(d.includeRepost&&repost?await votes(repost,d):[])],d,m.author.id);
 if(count<d.threshold){
  if(old&&d.autoRemove){if(repost)await repost.delete();await q('record.version_delete',[g.id,'starboard',id,old.revision]);}
  return;
 }
 const emoji=d.emojis[0]??m.reactions.cache.first()?.emoji.toString()??'⭐';
 const image=m.attachments.find(a=>a.contentType?.startsWith('image/'))?.url??m.embeds.find(e=>e.image)?.image?.url??'';
 const payload=await renderGuildMessage(d.message,context(g,m.author,m.channel,{'star.emoji':emoji,'star.count':count,'message.content':m.content||'(Attachment)','message.image':image,'message.link':m.url}),{mentions:false});
 if(repost?.flags.has(32768)&&payload.flags!==32768){await repost.delete();repost=null;}
 if(repost){if(old.data.count!==count)await repost.edit({...payload,attachments:[]});}
 else {repost=await dest.send(payload);if(d.botReact)for(const e of (d.singleEmoji?(d.emojis.length?d.emojis.slice(0,1):[emoji]):(d.emojis.length?d.emojis:[emoji])))await repost.react(emojiKey(e)).catch(()=>{});}
 const data=JSON.stringify({board:board.id,channel:dest.id,message:repost.id,source:m.channelId,sourceMessage:m.id,count});
 if(old)await q('record.version_update',[g.id,'starboard',id,data,actor,old.revision]);else try{await q('record.create',[g.id,'starboard',id,data,actor]);}catch(e){await repost.delete().catch(()=>{});throw e;}
}
async function serialized(g,board,m,actor){
 const key=g.id+':'+board.id+':'+m.id,prior=locks.get(key)??Promise.resolve();
 const next=prior.catch(()=>{}).then(async()=>{const fresh=await m.channel.messages.fetch({message:m.id,force:true});await update(g,board,fresh,actor);});
 locks.set(key,next);try{await next;}finally{if(locks.get(key)===next)locks.delete(key);}
}
export async function starboardReaction(reaction,user){return starboardMessageChanged(reaction.message,user.id);}
export async function starboardMessageChanged(m,actor){
 if(!m.guild)return;
 const g=m.guild,boards=(await list(g,'starboard_panels')).filter(r=>r.data.enabled);
 if(!boards.length)return;
 const destinations=boards.filter(b=>b.data.channel===m.channelId);
 if(destinations.length){
  const entry=(await list(g,'starboard')).find(r=>r.data.message===m.id&&r.data.channel===m.channelId);
  const b=destinations.find(b=>b.id===entry?.data.board&&b.data.includeRepost);
  if(b){const ch=await g.channels.fetch(entry.data.source).catch(()=>null);const source=await ch?.messages?.fetch(entry.data.sourceMessage).catch(()=>null);if(source)await serialized(g,b,source,actor);}
  return;
 }
 for(const board of boards)await serialized(g,board,m,actor).catch(e=>logError('starboard.panel',e));
}
export async function starboardTick(g){
 const pending=await list(g,'starboard_pending');if(!pending.length)return;
 const boards=await list(g,'starboard_panels');
 for(const r of pending.filter(x=>x.data.due<=Date.now()).slice(0,30)){
  const board=boards.find(x=>x.id===r.data.board&&x.data.enabled);
  if(board){const ch=await g.channels.fetch(r.data.source).catch(()=>null);const m=await ch?.messages?.fetch(r.data.sourceMessage).catch(()=>null);if(m)try{await serialized(g,board,m,g.client.user.id);}catch(e){logError('starboard.pending',e);continue;}}
  await q('record.version_delete',[g.id,'starboard_pending',r.id,r.revision]);
 }
}
export async function engagementModuleEnabled(g,module){
 if(!['starboard','temporary_voice'].includes(module))return false;
 return (await list(g,module==='starboard'?'starboard_panels':'temporary_voice_panels')).some(r=>r.data.enabled);
}
