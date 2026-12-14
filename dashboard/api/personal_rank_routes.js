import express from 'express';
import {requireRankMember,personalRankGuilds,readRankEditor,savePersonalRank,resetPersonalRank,validatePersonalRank,personalImageList,personalImageBytes,savePersonalImage,saveRankBackground,removePersonalImage} from '../../bot/features/personal_rank.js';
import {renderRankCard,xpProgress} from '../../bot/features/rank_card.js';
import {getDatabase} from '../../bot/global_addons/db.js';
import {AppError} from '../../bot/global_addons/error_logger.js';
export default function personalRankRoutes(client){
 const r=express.Router();
 r.use((req,res,next)=>{res.set('Cache-Control','private, no-store');next()});
 r.get('/servers',(req,res)=>res.json({items:personalRankGuilds(client,req.session.user_data)}));
 r.post('/background',async(req,res)=>res.json(await saveRankBackground(req.session.user_data.id,req.body)));
 r.get('/images',async(req,res)=>res.json({items:await personalImageList(req.session.user_data.id)}));
 r.post('/images',async(req,res)=>res.json(await savePersonalImage(req.session.user_data.id,req.body)));
 r.get('/images/:id',async(req,res)=>{const b=await personalImageBytes(req.session.user_data.id,req.params.id);if(!b)throw new AppError('Image not found',404);res.type('image/png').send(b)});
 r.delete('/images/:id',async(req,res)=>{await removePersonalImage(req.session.user_data.id,req.params.id);res.json({ok:true})});
 r.use('/servers/:guildId',async(req,res,next)=>{const {guild,member}=await requireRankMember(client,req.session.user_data,req.params.guildId);req.rankGuild=guild;req.rankMember=member;next()});
 r.get('/servers/:guildId',async(req,res)=>res.json(await readRankEditor(req.session.user_data.id,req.rankGuild.id)));
 r.put('/servers/:guildId',async(req,res)=>res.json(await savePersonalRank(req.session.user_data.id,'global',req.body.value)));
 r.delete('/servers/:guildId',async(req,res)=>res.json(await resetPersonalRank(req.session.user_data.id,'global')));
 r.post('/servers/:guildId/preview',async(req,res)=>{
 const user=req.rankMember.user,guild=req.rankGuild,value=validatePersonalRank(req.body.value);
 const background=value.imageId?await personalImageBytes(user.id,value.imageId):null;
 if(value.imageId&&!background)throw new AppError('Image not found',404);
 const xp=(await getDatabase().collection('xp_accounts').findOne({guild_id:guild.id,user_id:user.id}))?.xp??0;
 const rank=1+await getDatabase().collection('xp_accounts').countDocuments({guild_id:guild.id,xp:{$gt:xp}});
 const image=await renderRankCard(user,{...value,imageId:'',transparent:!value.backgroundEnabled||value.transparent},{...xpProgress(xp),rank},guild.id,undefined,background);
 res.json({image:'data:image/png;base64,'+image.toString('base64')});
 });
 return r;
}
