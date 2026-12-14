import {resolveHybrid,adaptOptions,securePrefixPath} from '../global_addons/hybrid_commands.js';
import {buttonCommandPaths} from '../../shared/builder_button_actions.js';
import {AppError} from '../global_addons/error_logger.js';
export async function dispatchBuilderCommand(i,text,dispatch){
 const entry=resolveHybrid(text,i.client.nexusCommands);
 if(!entry||!buttonCommandPaths.includes(entry.path)||securePrefixPath(entry.path))throw new AppError('This command is not available from message buttons.');
 const options=await adaptOptions(entry,{guild:i.guild,guildId:i.guildId,member:i.member});
 const fake={id:i.id,commandName:entry.command.name,commandId:null,createdTimestamp:i.createdTimestamp,user:i.user,member:i.member,guild:i.guild,guildId:i.guildId,channel:i.channel,channelId:i.channelId,client:i.client,memberPermissions:i.memberPermissions,appPermissions:i.appPermissions,options,isChatInputCommand:()=>true,isAutocomplete:()=>false,isContextMenuCommand:()=>false,isButton:()=>false,isModalSubmit:()=>false,isStringSelectMenu:()=>false,isUserSelectMenu:()=>false};
 for(const k of ['deferred','replied','ephemeral'])Object.defineProperty(fake,k,{get:()=>i[k]});
 for(const k of ['reply','editReply','followUp','fetchReply','deleteReply','deferReply'])fake[k]=i[k].bind(i);
 return dispatch(fake);
}
