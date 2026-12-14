import {validateCardLayout} from '../../shared/card_layout.js';
import {cardFont,cardFonts} from "../../shared/card_fonts.js";
import "./card_font_config.js";
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {getDatabase,sqlTx} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
import {defaults} from '../global_addons/config_registry.js';
import {config} from '../global_addons/config_service.js';
import {downloadAnimalImage} from './image_download.js';
import {isAssetId} from '../../shared/image_sources.js';
import {validCardPaint} from '../../shared/color_system.js';

const colors=['background','foreground','secondaryColor','progressColor','trackColor','avatarBorderColor','rankColor','overlayColor'];
const bounds={avatarSize:[60,164],avatarBorderWidth:[0,12],barHeight:[8,40],cornerRadius:[0,48],overlay:[0,90]};
const bools=['showAvatar','transparent','backgroundEnabled'];
const extra={rankColor:'#ffffff',overlayColor:'#000000',backgroundEnabled:true,layoutMode:'classic',avatarX:480,avatarY:95,textX:40,textY:188,barX:40,barY:202,barWidth:880,statsX:920,statsY:65,hiddenGuilds:[]};
Object.assign(bounds,{avatarX:[94,866],avatarY:[94,166],textX:[20,700],textY:[35,230],barX:[20,700],barY:[45,220],barWidth:[100,920],statsX:[160,940],statsY:[35,230]});
const fields=[...colors,...Object.keys(bounds),...bools,'font','backgroundPaint','imageId','layoutMode','hiddenGuilds','customDesign'];
const cdns=['cdn.discordapp.com','media.discordapp.net','i.imgur.com','images.unsplash.com','raw.githubusercontent.com','cdn.jsdelivr.net'];
export function personalRankDefaults(server={}){
 const base={...defaults('rank_card'),...extra},d={...base,...server};for(const [k,[min,max]] of Object.entries(bounds))d[k]=Math.max(min,Math.min(max,Number.isInteger(d[k])?d[k]:base[k]));for(const k of colors)if(!/^#[0-9a-f]{6}$/i.test(d[k]))d[k]=base[k];return Object.fromEntries(fields.map(k=>[k,k==='imageId'?'':structuredClone(d[k])]));
}
export function validatePersonalRank(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k)))throw new AppError('Invalid personal rank card');
 const v={...personalRankDefaults(),...input};
 for(const k of colors)if(typeof v[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(v[k]))throw new AppError('Use valid HEX colors');
 for(const [k,[min,max]] of Object.entries(bounds))if(!Number.isInteger(v[k])||v[k]<min||v[k]>max)throw new AppError('Invalid '+k);
 for(const k of bools)if(typeof v[k]!=='boolean')throw new AppError('Invalid '+k);
 if(!['classic','left','right','custom'].includes(v.layoutMode)||!Array.isArray(v.hiddenGuilds)||v.hiddenGuilds.length>1000||v.hiddenGuilds.some(x=>!/^\d{17,22}$/.test(x))||!cardFonts.includes(v.font)||!validCardPaint(v.backgroundPaint)||v.imageId!==''&&!isAssetId(v.imageId))throw new AppError('Invalid rank card style or image');
 try{validateCardLayout(v.customDesign,'rank')}catch{throw new AppError('Invalid custom card layout')}
 return v;
}
export async function requireRankMember(client,session,guildId){
 if(!/^\d{17,22}$/.test(guildId)||!session.guilds?.some(g=>g.id===guildId))throw new AppError('This server is not in your Discord account. Sign in again if you recently joined.',403);
 const guild=client.guilds.cache.get(guildId);if(!guild||!client.isReady())throw new AppError('Nexus must be connected to this server',503);
 const member=await guild.members.fetch({user:session.id,force:true}).catch(()=>null);
 if(!member)throw new AppError('You must be a member of this server',403);
 return {guild,member};
}
export function personalRankGuilds(client,session){return (session.guilds??[]).filter(g=>client.guilds.cache.has(g.id)).map(g=>({id:g.id,name:client.guilds.cache.get(g.id).name??g.name}));}
export async function readPersonalRank(userId,guildId){
 return (await getDatabase().collection('personal_rank_cards').findOne({user_id:userId,guild_id:guildId}))?.value??null;
}
export async function readRankEditor(userId,guildId){
 const value=await readPersonalRank(userId,'global')??await readPersonalRank(userId,guildId),server=await config(guildId,'rank_card');
 return {value:value?validatePersonalRank(value):personalRankDefaults(server),customized:!!value};
}
export async function savePersonalRank(userId,guildId,input){
 const value=validatePersonalRank(input);
 await sqlTx(async db=>{if(value.imageId&&!await db.collection('personal_rank_images').findOne({user_id:userId,id:value.imageId},{projection:{content:0}}))throw new AppError('Select an uploaded image owned by your account');
 const cards=db.collection('personal_rank_cards');if(!await cards.findOne({user_id:userId,guild_id:guildId})&&await cards.countDocuments({user_id:userId})>=100)throw new AppError('Maximum 100 customized servers');
 await cards.updateOne({user_id:userId,guild_id:guildId},{$set:{value,updatedAt:new Date()}},{upsert:true})});return {value,customized:true};
}
export async function resetPersonalRank(userId,guildId){await getDatabase().collection('personal_rank_cards').deleteOne({user_id:userId,guild_id:guildId});return guildId==='global'?{value:personalRankDefaults(),customized:false}:readRankEditor(userId,guildId);}
export async function personalImageList(userId){return getDatabase().collection('personal_rank_images').find({user_id:userId},{projection:{_id:0,content:0}}).sort({createdAt:-1}).toArray();}
export async function personalImageBytes(userId,id){
 if(!isAssetId(id))return null;const row=await getDatabase().collection('personal_rank_images').findOne({user_id:userId,id});return row?Buffer.from(row.content):null;
}
export async function normalizePersonalImage({base64,url}){
 if(!!url===!!base64)throw new AppError('Choose one image source');
 let data;
 try{
  let input;
  if(url)input=await downloadAnimalImage(url,cdns,5000,{format:'png',maxSize:1280});
  else {if(typeof base64!=='string'||base64.length>4000000||! /^[A-Za-z0-9+/]+={0,2}$/.test(base64))throw Error();input=Buffer.from(base64,'base64');}
  const image=sharp(input,{limitInputPixels:12000000,failOn:'error'}),meta=await image.metadata();
  if(!['png','jpeg','webp','gif'].includes(meta.format))throw Error();
  data=await image.rotate().resize(1280,720,{fit:'inside',withoutEnlargement:true}).png().toBuffer();
 }catch{throw new AppError('Choose a valid PNG, JPEG, WebP or GIF under 3 MB, or a supported public image CDN link');}
 if(data.length>1500000)throw new AppError('Optimized image is too large');
 return data;
}
export async function savePersonalImage(userId,{name,base64,url}){
 if(typeof name!=='string'||!name.trim()||name.length>80)throw new AppError('Enter an image name');
 const data=await normalizePersonalImage({base64,url});
 const id=randomUUID();
 await sqlTx(async db=>{const c=db.collection('personal_rank_images'),rows=await c.find({user_id:userId},{projection:{content:0}}).toArray();
 if(rows.length>=12||rows.reduce((n,r)=>n+r.bytes,0)+data.length>8_000_000)throw new AppError('Personal library limit: 12 images or 8 MB');
 await c.insertOne({user_id:userId,id,name:name.trim(),content:data,bytes:data.length,createdAt:new Date()});});return {id};
}
export async function saveRankBackground(userId,input){
 const data=await normalizePersonalImage(input),id=randomUUID();
 await sqlTx(async db=>{
  const c=db.collection('personal_rank_images'),cards=await db.collection('personal_rank_cards').find({user_id:userId}).toArray();
  const used=new Set(cards.map(r=>r.value?.imageId).filter(Boolean));
  const previous=await c.find({user_id:userId,directRankBackground:true},{projection:{content:0}}).toArray();
  for(const row of previous)if(!used.has(row.id)&&new Date(row.createdAt).getTime()<Date.now()-3600000)await c.deleteOne({user_id:userId,id:row.id});
  if(previous.filter(r=>!used.has(r.id)&&new Date(r.createdAt).getTime()>=Date.now()-3600000).length>=20)throw new AppError('Too many recent uploads. Try again later.');
  await c.insertOne({user_id:userId,id,name:'Rank background',directRankBackground:true,content:data,bytes:data.length,createdAt:new Date()});
 });
 return {id};
}
export async function removePersonalImage(userId,id){
 if(!isAssetId(id))throw new AppError('Invalid image');
 await sqlTx(async db=>{const cards=db.collection('personal_rank_cards');await cards.updateMany({user_id:userId,'value.imageId':id},{$set:{'value.imageId':''}});await db.collection('personal_rank_images').deleteOne({user_id:userId,id});});
}
export async function personalRankStyle(userId,guildId,server){
 const global=await readPersonalRank(userId,'global');if(global?.hiddenGuilds?.includes(guildId))return null;const v=global??await readPersonalRank(userId,guildId);if(!v)return null;
 const value=validatePersonalRank(v);
 return {settings:{...server,...value,layout:'compact',imageId:'',transparent:!value.backgroundEnabled||value.transparent},background:value.imageId?await personalImageBytes(userId,value.imageId):null};
}
