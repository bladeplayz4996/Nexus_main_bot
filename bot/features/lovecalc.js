import sharp from 'sharp';
import {createHash,randomInt} from 'node:crypto';
import {scoreKey,loveThemes} from '../../shared/lovecalc_settings.js';
import {config} from '../global_addons/config_service.js';
import {getDatabase} from '../global_addons/db.js';
import {imageBytes} from '../global_addons/template_service.js';
import {downloadAnimalImage} from './image_download.js';
import {socialAllowed,relationship} from './social_relationships.js';
import {AppError} from '../global_addons/error_logger.js';
const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export const loveScore=(g,a,b,p,now)=>createHash('sha256').update(scoreKey(g,a,b,p,now)).digest().readUInt32BE(0)%101;
const stats=()=>getDatabase().collection('love_stats');
export async function loveStats(g){const x=await stats().findOne({guild_id:g});return {calculations:x?.count??0,average:x?.count?Math.round(x.total/x.count*10)/10:0,last:x?.last??null}}
async function avatar(u){try{return await downloadAnimalImage(u.displayAvatarURL({extension:'png',size:128}),['cdn.discordapp.com','media.discordapp.net'],4000,{format:'png',maxSize:128})}catch{return null}}
async function circle(bytes){return bytes?sharp(bytes).resize(108,108,{fit:'cover'}).ensureAlpha().composite([{input:Buffer.from('<svg width="108" height="108"><circle cx="54" cy="54" r="54" fill="white"/></svg>'),blend:'dest-in'}]).png().toBuffer():null}
export async function loveCard(g,a,b,score,c){
 const [left,right]=loveThemes[c.theme]??loveThemes.rose;
 const bg=await imageBytes(g,c.background).catch(()=>null);
 const svg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="240"><defs><linearGradient id="g"><stop stop-color="${left}"/><stop offset="1" stop-color="${right}"/></linearGradient></defs><rect width="720" height="240" rx="20" fill="${bg?'#1d2639':'url(#g)'}" fill-opacity="${bg?'.64':'1'}"/><rect x="12" y="12" width="696" height="216" rx="16" fill="none" stroke="#fff" stroke-opacity=".38"/><circle cx="128" cy="104" r="57" fill="#26334a" stroke="#fff" stroke-width="3"/><circle cx="592" cy="104" r="57" fill="#26334a" stroke="#fff" stroke-width="3"/><path d="M360 174 C340 157 291 121 291 88 C291 50 337 35 360 69 C383 35 429 50 429 88 C429 121 380 157 360 174Z" fill="#ef658e" stroke="#fff" stroke-width="2"/><text x="360" y="112" font-family="sans-serif" font-size="35" font-weight="700" fill="#fff" text-anchor="middle">${score}%</text><g font-family="sans-serif" font-size="17" fill="white" font-weight="600" text-anchor="middle"><text x="128" y="185">${esc(a.username.slice(0,18))}</text><text x="592" y="185">${esc(b.username.slice(0,18))}</text><text x="360" y="214" font-size="12" letter-spacing="2">NEXUS · FOR FUN</text></g></svg>`);
 let image=bg?sharp(bg,{limitInputPixels:12000000}).resize(720,240,{fit:'cover'}).composite([{input:svg}]):sharp(svg);
 const [av,bv]=await Promise.all([avatar(a).then(circle),avatar(b).then(circle)]);const parts=[];if(av)parts.push({input:av,left:74,top:50});if(bv)parts.push({input:bv,left:538,top:50});if(parts.length)image=sharp(await image.png().toBuffer()).composite(parts);return image.png().toBuffer()
}
const sessions=new Map();
function buttonRows(id){return [{type:1,components:[['random','Random'],['change','Change user'],['propose','Propose?']].map(([op,label])=>({type:2,style:2,label,custom_id:'nx:love:'+id+':'+op}))}]}
async function check(i,u){if(!i.guildId)throw new AppError('Server only');const c=await config(i.guildId,'love');if(!c.enabled)throw new AppError('LoveCalc is disabled');if(!u||u.bot||u.id===i.user.id||!await i.guild.members.fetch(u.id).catch(()=>null)||!await socialAllowed(i.guildId,u.id))throw new AppError('Choose another member who allows friendly actions');return c}
async function make(i,u,c,id){
 const score=loveScore(i.guildId,i.user.id,u.id,c.scoreChange);
 const out={content:'**'+i.user.username+' + '+u.username+' · '+score+'%**\nA fictional compatibility score, just for fun.',allowedMentions:{parse:[]},attachments:[],components:c.buttons?buttonRows(id):[]};
 try{out.files=[{attachment:await loveCard(i.guildId,i.user,u,score,c),name:'nexus-lovecalc.png'}]}catch{}
 await stats().updateOne({guild_id:i.guildId},{$inc:{count:1,total:score},$set:{last:new Date()}},{upsert:true});
 return out;
}
function remember(i,u){const id=createHash('sha256').update(i.guildId+':'+i.user.id+':'+Date.now()+':'+randomInt(1000000)).digest('hex').slice(0,18);sessions.set(id,{guild:i.guildId,owner:i.user.id,target:u.id,expires:Date.now()+900000,busy:false});if(sessions.size>2000)sessions.delete(sessions.keys().next().value);return id}
export async function loveCommand(i){const u=i.options.getUser('user'),c=await check(i,u);const id=remember(i,u);return i.editReply(await make(i,u,c,id))}
export async function loveInteraction(i){
 const [, ,id,op]=i.customId.split(':'),s=sessions.get(id);
 if(!s||s.expires<Date.now()||s.guild!==i.guildId||s.owner!==i.user.id)return i.reply({content:'This LoveCalc control is expired or belongs to another user.',flags:64});
 if(s.busy)return i.reply({content:'Please wait for the previous calculation.',flags:64});
 const settings=await config(i.guildId,'love');if(!settings.enabled||!settings.buttons)return i.reply({content:'LoveCalc controls are disabled.',flags:64});
 if(op==='change')return i.reply({content:'Choose another member',flags:64,components:[{type:1,components:[{type:5,custom_id:'nx:love:'+id+':select',min_values:1,max_values:1}]}]});
 if(op==='propose'){await i.deferReply({flags:64});const u=await i.client.users.fetch(s.target).catch(()=>null);await check(i,u);return relationship({guildId:i.guildId,user:i.user,commandName:'bond',options:{getUser:()=>u},editReply:x=>i.editReply(x)},'request')}
 s.busy=true;await i.deferReply({flags:64});
 try{
  let u=null;if(op==='select')u=await i.client.users.fetch(i.values[0]).catch(()=>null);
  if(op==='random'){const candidates=[...i.guild.members.cache.values()].filter(m=>!m.user.bot&&m.id!==i.user.id);for(let j=0;j<Math.min(candidates.length,25);j++){const index=randomInt(candidates.length),m=candidates.splice(index,1)[0];if(await socialAllowed(i.guildId,m.id)){u=m.user;break}}}
  const c=await check(i,u),next=remember(i,u);await i.editReply(await make(i,u,c,next));
 }catch(e){await i.editReply(e instanceof AppError?e.message:'LoveCalc unavailable; try again.')}finally{s.busy=false}
}
