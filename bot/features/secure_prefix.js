import {resolveHybrid,adaptOptions,securePrefixPath} from '../global_addons/hybrid_commands.js';
import {AppError} from '../global_addons/error_logger.js';
import {sendInteractionError} from '../global_addons/interaction_visibility.js';
const duration=300;
const allowed=(owner,path,expires,now)=>/^\d{17,22}$/.test(owner)&&securePrefixPath(path)&&Number.isSafeInteger(expires)&&expires>=Math.floor(now/1000)&&expires<=Math.floor(now/1000)+duration;
export function securePrefixPrompt(entry,owner,now=Date.now()){
 if(!securePrefixPath(entry.path))throw new AppError('Unknown private command.');
 if(entry.words.length)throw new AppError('Do not type confidential arguments in chat. Remove any sensitive message you posted, then run the command without arguments to open a private form.');
 const expires=Math.floor(now/1000)+duration;
 return {content:'Continue with the private form. Only the person who requested it can open it; it expires in five minutes.',components:[{type:1,components:[{type:2,style:1,label:'Open private form',custom_id:'nx:secure:'+owner+':'+entry.path+':'+expires}]}],allowedMentions:{parse:[]}};
}
export async function securePrefixInteraction(i,dispatch,now=Date.now()){
 const [ns,kind,owner,path,exp]=i.customId.split(':'),expires=Number(exp);
 if(ns!=='nx'||!['secure','secureform'].includes(kind)||i.user.id!==owner||!allowed(owner,path,expires,now))throw new AppError('This private form expired or belongs to another member.');
 const entry=resolveHybrid(path.replaceAll('.',' '),i.client.nexusCommands);
 if(!entry||entry.path!==path)throw new AppError('This command is no longer available.');
 if(i.isButton()&&kind==='secure'){
  return i.showModal({custom_id:'nx:secureform:'+owner+':'+path+':'+expires,title:'Nexus · Private command',components:entry.options.map(o=>({type:1,components:[{type:4,custom_id:o.name,label:(o.type===6?'Member ID or mention':o.description??o.name).slice(0,45),style:o.type===3&&o.name!=='key'?2:1,required:!!o.required,max_length:Math.min(o.max_length??(o.type===3?2000:64),4000)}]}))});
 }
 if(!i.isModalSubmit()||kind!=='secureform')throw new AppError('Invalid private form.');
 await i.deferReply({flags:64});
 entry.words=entry.options.map(o=>i.fields.getTextInputValue(o.name));entry.literalArguments=true;
 const options=await adaptOptions(entry,{guild:i.guild,guildId:i.guildId,member:i.member});
 const fake={nexusPrefix:true,secureModal:true,id:i.id,commandName:entry.command.name,commandId:null,createdTimestamp:i.createdTimestamp,user:i.user,member:i.member,guild:i.guild,guildId:i.guildId,channel:i.channel,channelId:i.channelId,client:i.client,memberPermissions:i.memberPermissions,appPermissions:i.appPermissions,options,isChatInputCommand:()=>true,isAutocomplete:()=>false,isContextMenuCommand:()=>false,isButton:()=>false,isModalSubmit:()=>false,isStringSelectMenu:()=>false,isUserSelectMenu:()=>false};
 for(const k of ['deferred','replied','ephemeral'])Object.defineProperty(fake,k,{get:()=>i[k]});
 for(const k of ['reply','editReply','followUp','fetchReply','deleteReply'])fake[k]=i[k].bind(i);
 fake.deferReply=async()=>{};
 fake.prefixFailure=msg=>sendInteractionError(i,msg,path);
 return dispatch(fake);
}
