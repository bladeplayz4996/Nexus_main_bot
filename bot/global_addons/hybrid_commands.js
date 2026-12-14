// Registry-backed text command adapter. Confidential inputs use native Discord modals.
import { MessageFlagsBitField, PermissionFlagsBits } from 'discord.js';
import { AppError } from './error_logger.js';
import { privateCommand } from './interaction_visibility.js';

// Confidential input is collected through a real, owner-bound Discord modal.
const confidential = new Set(['server.rescue-use','server.report','server.appeal','social.letter']);
export const securePrefixPath=path=>confidential.has(path);
export const hybridSupported = path => typeof path==='string'&&path.length>0;
export const hybridAliases = {serverinfo:'info.server',userinfo:'info.user',avatar:'avater',roleinfo:'info.role',channelinfo:'info.channel',bal:'balance',roll:'dice'};
const defaultSub = {lb:'overall',ban:'add',warn:'add',lock:'channel',timeout:'add',coinflip:'play',meme:'random',colour:'show'};
export function tokenize(input){
  const tokens=[];let text='',quote='',escaped=false,open=false;
  for(const c of input){
    if(escaped){text+=c;escaped=false;open=true;continue;}
    if(c==='\\'){escaped=true;open=true;continue;}
    if(quote){if(c===quote)quote='';else text+=c;continue;}
    if(c==='"'||c==="'"){if(!open){quote=c;open=true;}else text+=c;continue;}
    if(/\s/.test(c)){if(open){tokens.push(text);text='';open=false;}continue;}
    text+=c;open=true;
  }
  if(escaped||quote)throw new AppError('Close the quotation marks or escape sequence.');
  if(open)tokens.push(text);
  return tokens;
}
export function leafCatalog(commands){
  const all=[];
  for(const c of commands.values()){
    const walk=(opts,parts)=>{
      if(opts.some(o=>o.type===1||o.type===2)){for(const o of opts)if([1,2].includes(o.type))walk(o.options??[],[...parts,o.name]);}
      else all.push({path:parts.join('.'),parts,options:opts,command:c,supported:hybridSupported(parts.join('.'))});
    };walk(c.options??c.manifest?.options??[],[c.name]);
  }
  return all;
}
export function resolveHybrid(input,commands){
  const words=tokenize(input);if(!words.length)return null;
  let root=words.shift().toLowerCase(),sub=[];
  if(!commands.has(root)&&Object.hasOwn(hybridAliases,root)){[root,...sub]=hybridAliases[root].split('.');}
  const c=commands.get(root);if(!c)return null;
  let opts=c.options??c.manifest?.options??[],parts=[root];
  for(let depth=0;depth<2&&opts.some(o=>[1,2].includes(o.type));depth++){
    const n=sub.shift()??words[0]?.toLowerCase();
    let next=opts.find(o=>[1,2].includes(o.type)&&o.name===n);
    if(next){if(words[0]?.toLowerCase()===n)words.shift();}
    else if(depth===0&&defaultSub[root])next=opts.find(o=>o.type===1&&o.name===defaultSub[root]);
    if(!next)throw new AppError('Choose a subcommand: '+opts.filter(o=>[1,2].includes(o.type)).map(o=>o.name).join(', '));
    parts.push(next.name);opts=next.options??[];
  }
  return {command:c,path:parts.join('.'),parts,options:opts,words,supported:hybridSupported(parts.join('.'))};
}
export const usage = (entry,prefix='!') => prefix+entry.parts.join(' ')+(securePrefixPath(entry.path)?' (opens a private form)':entry.options.length?' '+entry.options.map(o=>o.required?'‹'+o.name+'›':'['+o.name+']').join(' '):'');
function valuesFor(entry){
  const positional=[],named=new Map(),words=entry.words;
  let current=null;
  for(const x of words){
    if(!entry.literalArguments&&x.startsWith('--')){
      const [name,...rest]=x.slice(2).split('=');
      if(!entry.options.some(o=>o.name===name)||named.has(name))throw new AppError('Unknown or duplicate option: '+name);
      current=name;named.set(name,rest.length?[rest.join('=')]:[]);
    }else if(current)named.get(current).push(x);else positional.push(x);
  }
  const out={};
  for(let j=0;j<entry.options.length;j++){
    const o=entry.options[j];
    if(o.type===11&&!named.has(o.name))continue;
    if(named.has(o.name)){const a=named.get(o.name);out[o.name]=a.length?a.join(' '):o.type===5?'true':'';}
    else if(positional.length){out[o.name]=o.type===3&&j===entry.options.length-1?positional.splice(0).join(' '):positional.shift();}
    else if(o.required&&o.type!==11)throw new AppError('Missing option: '+o.name);
  }
  if(positional.length)throw new AppError('Too many arguments. Quote multi-word values or use --option value.');
  return out;
}
const idOf=(value,type)=>{
  const v=String(value??'');
  const pattern=type===6?/^(?:<@!?(\d{17,22})>|(\d{17,22}))$/:type===8?/^(?:<@&(\d{17,22})>|(\d{17,22}))$/:/^(?:<#(\d{17,22})>|(\d{17,22}))$/;
  const match=v.match(pattern);return match?.[1]??match?.[2];
};
export async function adaptOptions(entry,m){
  const raw=valuesFor(entry),data=[],members=new Map(),attachments=[...(m.attachments?.values?.()??[])];let attachmentIndex=0;
  for(const o of entry.options){
    let value=raw[o.name],object;
    if(o.type===11){if(value)throw new AppError('Attach the file to your command message.');object=attachments[attachmentIndex++]??(!attachments.length&&attachmentIndex===1?m.attachments?.first?.():null);if(object)value=object.id;}
    if(value===undefined){if(o.required)throw new AppError('Missing option: '+o.name);continue;}
    if(o.type===3){
      if(value.length>(o.max_length??2000)||value.length<(o.min_length??0))throw new AppError('Invalid length for '+o.name);
    }else if(o.type===4||o.type===10){
      if(!/^-?\d+(?:\.\d+)?$/.test(value))throw new AppError('Enter a number for '+o.name);
      value=Number(value);if(!Number.isFinite(value)||o.type===4&&!Number.isSafeInteger(value)||value<(o.min_value??-Number.MAX_SAFE_INTEGER)||value>(o.max_value??Number.MAX_SAFE_INTEGER))throw new AppError('Number outside allowed range for '+o.name);
    }else if(o.type===5){
      if(!['true','false','yes','no','on','off','1','0'].includes(value.toLowerCase()))throw new AppError('Use true or false for '+o.name);
      value=['true','yes','on','1'].includes(value.toLowerCase());
    }else if([6,7,8,9].includes(o.type)){
      const role=o.type===8||o.type===9&&String(value).startsWith('<@&');
      const id=idOf(value,role?8:o.type===7?7:6);
      if(!id)throw new AppError('Use a Discord mention or ID for '+o.name);
      try{
        if(role)object=await m.guild.roles.fetch(id);
        else if(o.type===7)object=await m.guild.channels.fetch(id);
        else{const member=await m.guild.members.fetch(id);members.set(o.name,member);object=member.user;}
      }catch{}
      if(!object||o.type===7&&(object.guildId!==m.guildId||o.channel_types?.length&&!o.channel_types.includes(object.type)||!object.permissionsFor?.(m.member)?.has(PermissionFlagsBits.ViewChannel)))throw new AppError('Invalid or inaccessible '+o.name);
      value=id;
    }else if(o.type!==11)throw new AppError('This option requires a slash command.');
    if(o.choices?.length&&!o.choices.some(c=>c.value===value))throw new AppError('Choose '+o.name+': '+o.choices.map(c=>c.value).join(', '));
    data.push({name:o.name,type:o.type,value,...(o.type===6?{user:object,member:members.get(o.name)}:o.type===7?{channel:object}:o.type===8?{role:object}:o.type===9?{mentionable:object}:o.type===11?{attachment:object}:{})});
  }
  const get=(name,required=false)=>{const x=data.find(d=>d.name===name);if(!x&&required)throw new AppError('Missing option: '+name);return x??null;};
  const read=(name,required,key='value')=>get(name,required)?.[key]??null;
  return {data,get,getString:(n,r)=>read(n,r),getInteger:(n,r)=>read(n,r),getNumber:(n,r)=>read(n,r),getBoolean:(n,r)=>read(n,r),getUser:(n,r)=>read(n,r,'user'),getMember:(n,r)=>read(n,r,'member'),getRole:(n,r)=>read(n,r,'role'),getChannel:(n,r)=>read(n,r,'channel'),getMentionable:(n,r)=>read(n,r,'mentionable'),getAttachment:(n,r)=>read(n,r,'attachment'),getSubcommand:()=>entry.parts.length>1?entry.parts.at(-1):null,getSubcommandGroup:()=>entry.parts.length===3?entry.parts[1]:null};
}
const normalize=(input,edit=false)=>{
  const v=typeof input==='string'?{content:input}:{...input};
  const flags=MessageFlagsBitField.resolve(v.flags??0);
  delete v.ephemeral;delete v.fetchReply;delete v.withResponse;
  const allowed=flags & (4|32768|(edit?0:4096));
  if(allowed)v.flags=allowed;else delete v.flags;
  if(v.content===null&&!edit)delete v.content;
  v.allowedMentions={parse:[],repliedUser:false,...(v.allowedMentions?.users?{users:v.allowedMentions.users}:{}),...(v.allowedMentions?.roles?{roles:v.allowedMentions.roles}:{})};
  return v;
};
export async function createPrefixInteraction(m,entry){
  const options=await adaptOptions(entry,m);
  let response=null,dm=null;
  const i={nexusPrefix:true,nexusSourceMessage:m,id:m.id,commandName:entry.command.name,commandId:null,createdTimestamp:m.createdTimestamp,user:m.author,member:m.member,guild:m.guild,guildId:m.guildId,channel:m.channel,channelId:m.channelId,client:m.client,memberPermissions:m.channel.permissionsFor?.(m.member)??{has:()=>false},appPermissions:m.channel.permissionsFor?.(m.guild.members.me),options,deferred:false,replied:false,ephemeral:false,
    isChatInputCommand:()=>true,isAutocomplete:()=>false,isContextMenuCommand:()=>false,isStringSelectMenu:()=>false,isUserSelectMenu:()=>false,isButton:()=>false,isModalSubmit:()=>false};
  const destination=async(isPrivate)=>{if(!isPrivate)return m.channel;if(!dm)dm=await m.author.createDM();return dm;};
  const send=async(payload,privateFlag)=>{const dest=await destination(privateFlag);if(!privateFlag&&entry.replyToTrigger&&!response)return m.reply(normalize(payload));return dest.send(normalize(payload));};
  i.deferReply=async(payload={})=>{
    i.ephemeral=privateCommand(entry.path)||Boolean(MessageFlagsBitField.resolve(payload.flags??0)&64);
    // Private commands are not executed at all unless DMs can receive responses.
    if(i.ephemeral){try{response=await send({content:'Processing your Nexus command privately…'},true);}catch{throw new AppError('Enable direct messages from server members to use this private text command.');}}
    i.deferred=true;
  };
  i.editReply=async(payload)=>{
    if(!i.ephemeral&&Boolean(MessageFlagsBitField.resolve(payload?.flags??0)&64))return send(payload,true);
    if(response&&i.ephemeral&&(MessageFlagsBitField.resolve(payload?.flags??0)&32768)&&!(response.flags?.has?.(32768))){const old=response;response=await send(payload,true);await old.delete().catch(()=>{});}
    else response=response?await response.edit(normalize(payload,true)):await send(payload,i.ephemeral);
    i.replied=true;return response;
  };
  i.reply=async(payload)=>{if(i.replied||i.deferred)throw new AppError('Reply already started');const privateFlag=i.ephemeral||privateCommand(entry.path)||Boolean(MessageFlagsBitField.resolve(payload?.flags??0)&64);response=await send(payload,privateFlag);i.replied=true;return response;};
  i.followUp=async(payload)=>send(payload,i.ephemeral||Boolean(MessageFlagsBitField.resolve(payload?.flags??0)&64));
  i.fetchReply=async()=>{if(!response)throw new AppError('No response yet');return response;};
  i.deleteReply=async()=>{if(response){await response.delete();response=null;}};
  i.prefixFailure=async(message)=>{
    try{if(i.ephemeral&&response&&!response.flags?.has?.(32768)){await response.edit({content:message,embeds:[],components:[],allowedMentions:{parse:[]}});return;}
      await send({content:message},true);
    }catch{await m.channel.send({content:'Nexus could not complete this command privately. Enable server DMs and try again.',allowedMentions:{parse:[]}}).catch(()=>{});}
  };
  return i;
}
export function hybridHelp(commands,prefix,query=''){
 const entries=leafCatalog(commands).filter(x=>x.supported);
 if(query){const q=query.toLowerCase().replace(/^[/!]/,'').replaceAll(' ','.');const found=entries.filter(x=>x.path===q||x.path.startsWith(q+'.'));return found.length?found.slice(0,30).map(x=>'`'+usage(x,prefix)+'` — '+(x.command.description??'')).join('\n').slice(0,3800):'No matching text command. Try '+prefix+'help.';}
 const groups=new Map();for(const e of entries){const cat=e.command.category??'Other';if(!groups.has(cat))groups.set(cat,new Set());groups.get(cat).add(e.parts[0]);}
 return '**Nexus text commands** · '+entries.length+' supported paths\nUse `'+prefix+'help <command>` for syntax. Quote multi-word arguments or use `--option value`. Private replies are sent by DM; your typed message remains visible in its channel.\n\n'+[...groups].map(([cat,names])=>'**'+cat+'** — '+[...names].map(n=>'`'+n+'`').join(' · ')).join('\n');
}
