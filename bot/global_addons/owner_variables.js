import {variableDisabled} from './owner_controls.js';
// Owner-only runtime context. Values are allowlisted, never arbitrary property paths.
export const OWNER_CONTEXT = Symbol('owner-template-context');
const userFields=['id','username','display_name','mention','avatar','banner','nickname','created_at','joined_at','account_age','roles','highest_role','role_count','is_bot','permissions'];
const groups={
 user:userFields, actor:['id','username','display_name','mention','avatar'], executor:['id','username','mention','avatar'], moderator:['id','username','mention','avatar'], target:['id','username','display_name','mention','avatar'],
 guild:['name','id','icon','banner','owner','owner.id','owner.mention','member_count','human_count','bot_count','boost_count','boost_level','created_at','role_count','channel_count','description'],
 channel:['id','name','mention','type','topic','category','created_at','slowmode','nsfw'],
 role:['id','name','mention','color','position','permissions','member_count','created_at','added','removed','before.name','after.name'],
 message:['id','content','before','after','author','author.id','author.mention','author.avatar','jump_url','created_at','edited_at','deleted_at','channel','attachments','attachment_count','deleted_count'],
 command:['name','id','description','category','prefix','arguments','executor','target','result','error','response_time'],
 case:['id','reason'], moderation:['action','reason','duration','warning_count'],
 inviter:['name','id'], links:['dashboard','commands','support'],
 bot:['name','id','avatar','version','mention','prefix'], timestamp:['unix','relative'], event:['name','type','changes'], workflow:['name','choice'], argument:['text']
};
export const advancedVariables=[...new Set([...Object.entries(groups).flatMap(([p,fs])=>fs.map(f=>p+'.'+f)), 'actor','executor','moderator','target','channel','role','timestamp'])];
const iso=x=>x instanceof Date && !isNaN(x)?x.toISOString():undefined;
const mention=id=>id?'<@'+id+'>':undefined;
const flatten=(prefix,values)=>Object.fromEntries(Object.entries(values).map(([k,v])=>[prefix+'.'+k,v]));
export function userValues(u,m){
 return {id:u?.id,username:u?.username,display_name:m?.displayName??u?.globalName??u?.username,mention:mention(u?.id),avatar:u?.displayAvatarURL?.(),banner:u?.bannerURL?.(),nickname:m?.nickname,created_at:iso(u?.createdAt),joined_at:iso(m?.joinedAt),account_age:u?.createdTimestamp?Math.floor((Date.now()-u.createdTimestamp)/86400000)+' days':undefined,roles:m?.roles?.cache?.map?.(r=>r.toString())?.join(', '),highest_role:m?.roles?.highest?.toString(),role_count:m?.roles?.cache?.size,is_bot:u?.bot,permissions:m?.permissions?.toArray?.().join(', ')};
}
export function roleValues(r){return flatten('role',{id:r?.id,name:r?.name,mention:r?.id?'<@&'+r.id+'>':undefined,color:r?.hexColor,position:r?.position,permissions:r?.permissions?.toArray?.().join(', '),member_count:r?.members?.size,created_at:iso(r?.createdAt)});}
export function advancedContext(g,u,c,extra={}){
 const m=g?.members?.cache?.get(u?.id), bot=g?.client?.user, now=Math.floor(Date.now()/1000), full=g?.members?.cache?.size===g?.memberCount;
 return {...flatten('user',userValues(u,m)),...flatten('guild',{name:g?.name,id:g?.id,icon:g?.iconURL?.(),banner:g?.bannerURL?.(),owner:mention(g?.ownerId),'owner.id':g?.ownerId,'owner.mention':mention(g?.ownerId),member_count:g?.memberCount,human_count:full?g?.members?.cache?.filter?.(x=>!x.user.bot)?.size:undefined,bot_count:full?g?.members?.cache?.filter?.(x=>x.user.bot)?.size:undefined,boost_count:g?.premiumSubscriptionCount,boost_level:g?.premiumTier,created_at:iso(g?.createdAt),role_count:g?.roles?.cache?.size,channel_count:g?.channels?.cache?.size,description:g?.description}),...flatten('channel',{id:c?.id,name:c?.name,mention:c?.id?'<#'+c.id+'>':undefined,type:c?.type,topic:c?.topic,category:c?.parent?.name,created_at:iso(c?.createdAt),slowmode:c?.rateLimitPerUser,nsfw:c?.nsfw}),...flatten('bot',{name:bot?.username,id:bot?.id,avatar:bot?.displayAvatarURL?.(),version:'V6',mention:mention(bot?.id)}),timestamp:'<t:'+now+':F>','timestamp.unix':now,'timestamp.relative':'<t:'+now+':R>',channel:c?.id?'<#'+c.id+'>':undefined,...extra};
}
export function ownerContext(ctx,aliases={}) {
 const v={...ctx,[OWNER_CONTEXT]:true};
 const alias=(dest,src)=>{if(v[dest]==null&&v[src]!=null)v[dest]=v[src];};
 for(const p of ['actor','executor','moderator','target']){alias(p,p+'.mention');}
 for(const f of ['id','username','mention','avatar'])alias('executor.'+f,'actor.'+f);
 for(const [a,b] of Object.entries({'role':'role.mention','actor.display_name':'actor.name','message.before':'before.content','message.after':'after.content','message.jump_url':'message.link','event.name':'event.title','event.changes':'event.details','case.reason':'reason','moderation.reason':'reason','moderation.duration':'duration','moderation.warning_count':'warns.count','command.result':'response.text','command.prefix':'prefix','bot.prefix':'prefix','command.arguments':'args'}))alias(a,b);
 for(const [a,b] of Object.entries(aliases))if(/^custom\.[a-z0-9_]+$/.test(a)&&[...advancedVariables,...Object.keys(ctx)].includes(b))v[a]=variableDisabled(b)?undefined:v[b];
 return v;
}
export function ownerToken(expression,ctx,allowed){
 const [key,...parts]=expression.split('|');if(!allowed.includes(key)&&!/^custom\.[a-z0-9_]+$/.test(key))return '';
 if(variableDisabled(key))return '';
 let value=ctx[key];
 for(const part of parts){if(part.startsWith('default:')&&(value==null||value===''))value=part.slice(8);else if(part==='upper')value=String(value??'').toUpperCase();else if(part==='lower')value=String(value??'').toLowerCase();else if(part==='number'&&value!=null&&Number.isFinite(Number(value)))value=Number(value).toLocaleString('en-US');else if(part==='date'&&value&&Number.isFinite(Date.parse(value)))value=new Date(value).toISOString().slice(0,10);else if(part==='duration'&&value!=null&&Number.isFinite(Number(value)))value=Math.floor(Number(value)/60)+'m '+Math.floor(Number(value)%60)+'s';else if(part.startsWith('plural:')&&value!=null){const [one,many]=part.slice(7).split(':');value=Number(value)===1?one:many??one;}}
 return String(value??'');
}
