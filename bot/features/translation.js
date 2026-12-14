import {PermissionFlagsBits as P} from 'discord.js';
import {config} from '../global_addons/config_service.js';
import {getDatabase} from '../global_addons/db.js';
import {cooldown} from '../global_addons/cooldown_manager.js';
import {AppError} from '../global_addons/error_logger.js';
import {translationLanguage,defaultTranslationLanguage,translationMenu,mentionTranslation} from '../../shared/translation.js';
import {requestTranslation} from './translation_provider.js';
const preferences=()=>getDatabase().collection('translation_preferences');
export async function preferredLanguage(userId){
 const row=await preferences().findOne({user_id:userId});
 return translationLanguage(row?.language)?.value??defaultTranslationLanguage;
}
export async function translateSetting(i){
 return i.editReply(translationMenu(i.user.id,await preferredLanguage(i.user.id)));
}
export async function translationSelect(i){
 const match=/^nx:translate:language:(\d{17,22})$/.exec(i.customId??'');
 if(!match||match[1]!==i.user.id||i.message?.author?.id!==i.client.user.id)return i.reply({content:'This translation settings menu belongs to another user.',flags:64,allowedMentions:{parse:[]}});
 const language=i.values?.length===1?translationLanguage(i.values[0]):null;
 if(!language)return i.reply({content:'Choose an available language.',flags:64});
 await i.deferUpdate();
 if(language.value===defaultTranslationLanguage)await preferences().deleteOne({user_id:i.user.id});
 else await preferences().updateOne({user_id:i.user.id},{$set:{language:language.value,updatedAt:new Date()}},{upsert:true});
 return i.editReply(translationMenu(i.user.id,language.value));
}
export async function translateNow(i){
 const c=await config(i.guildId,'utility_plus');
 if(!c.enabled||!c.translate)throw new AppError('Translation is disabled. Ask a server administrator to enable External Lookups → Translation.');
 if(!(await cooldown('global','translate-provider',i.user.id,8)))throw new AppError('Please wait a few seconds before requesting another translation.');
 const word=i.options.getString('word'),target=i.options.getString('language');
 let result;try{result=await requestTranslation(word,target)}catch(e){throw new AppError(e.message)}
 const name=translationLanguage(result.target)?.name??result.target,source=translationLanguage(result.source)?.name??result.source;
 const note=result.unchanged?(result.method==='script'?'Text appears to already be in the selected language.':'The public provider’s source estimate matches the target. If this is incorrect, use an automatic-detection provider.'):(result.method==='automatic'?'Source detected automatically.':'Source inferred locally; incomplete or mixed-language text may be inaccurate.');
 const description=result.text.length>3800?result.text.slice(0,3800)+'…':result.text;
 const payload={embeds:[{title:'Translation · '+name,description,color:0x38bdf8,fields:[{name:'Source → Target',value:source+' → '+name,inline:true}],footer:{text:result.provider+' · '+note}}],allowedMentions:{parse:[],repliedUser:false}};
 if(result.text.length>3800)payload.files=[{attachment:Buffer.from(result.text,'utf8'),name:'translation.txt'}];
 return i.editReply(payload);
}
// Return the referenced message's text only; never follow arbitrary URLs, other
// channel references, embeds, files, or messages the requesting member cannot read.
export async function replyTranslationEntry(m,registry){
 if(!mentionTranslation(m.content,m.client.user.id))return null;
 if(!m.reference?.messageId)throw new AppError('Reply to a text message, then mention Nexus with t or translate.');
 if(m.reference.channelId&&m.reference.channelId!==m.channelId||m.reference.guildId&&m.reference.guildId!==m.guildId)throw new AppError('Only replies to messages in this channel can be translated.');
 if(!m.channel.permissionsFor?.(m.member)?.has(P.ReadMessageHistory))throw new AppError('Read Message History permission is required to translate a reply.');
 const source=await m.fetchReference().catch(()=>null);
 if(!source||source.channelId!==m.channelId||source.guildId!==m.guildId)throw new AppError('The replied message is unavailable.');
 const word=source.content?.trim();if(!word)throw new AppError('The replied message has no readable text.');
 if(word.length>2000)throw new AppError('The replied message is longer than 2000 characters. Use /translate now with a shorter excerpt.');
 const command=registry.get('translate'),leaf=command?.options?.find(x=>x.name==='now'&&x.type===1);
 if(!leaf)throw new AppError('Translation command unavailable.');
 return {command,path:'translate.now',parts:['translate','now'],options:leaf.options,words:[word,await preferredLanguage(m.author.id)],literalArguments:true,replyToTrigger:true};
}
