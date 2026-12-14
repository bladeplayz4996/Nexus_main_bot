import {mentionTranslation} from '../../shared/translation.js';
import {replyTranslationEntry} from './translation.js';
import {securePrefixPrompt} from './secure_prefix.js';
import {getWorkflow} from './owner_management.js';
import {createPrefixInteraction,resolveHybrid,usage,securePrefixPath} from '../global_addons/hybrid_commands.js';
import {AppError} from '../global_addons/error_logger.js';
import { ignoredCommand } from '../global_addons/command_restrictions.js';
import { config } from '../global_addons/config_service.js';



export async function prefixCommand(m,dispatch) {
  const c = await config(m.guildId, 'settings');
  if (!m.member || !c.prefixEnabled || ignoredCommand(c,m.member,m.channelId)) {
    return;
  }
  const mention = new RegExp('^<@!?' + m.client.user.id + '>\\s*'),
    prefix = c.prefix && m.content.startsWith(c.prefix) ? c.prefix : m.content.match(mention)?.[0];
  const shorthand=mentionTranslation(m.content,m.client.user.id);
  if (!prefix&&!shorthand) {
    return;
  }
  const [name] = m.content.slice(prefix?.length??0).trim().toLowerCase().split(/\s+/);
  const registry=m.client.nexusCommands;
  if(!registry||typeof dispatch!=='function')return;
  let entry;
  try {
    if(shorthand){entry=await replyTranslationEntry(m,registry);if(entry)await dispatch(await createPrefixInteraction(m,entry));return;}
    const input=m.content.slice(prefix.length).trim();
    const w=registry.has(name)?null:getWorkflow(name,m.guildId);
    if(w&&!['help','ping','serverinfo'].includes(name)){
      const arg=input.slice(name.length).trim();
      entry=resolveHybrid('studio',registry);
      entry.words=arg?[name,arg]:[name];entry.literalArguments=true;
    }else entry=resolveHybrid(input,registry);
    if(!entry)return;
    if(securePrefixPath(entry.path))return await m.channel.send(securePrefixPrompt(entry,m.author.id));
    const interaction=await createPrefixInteraction(m,entry);
    await dispatch(interaction);
  }catch(error){
    const msg=error instanceof AppError?error.message:'Could not prepare the text command. Verify input and bot permissions.';
    // No raw argument values or confidential data in a public fallback.
    const content=(msg+(entry?'\nUsage: '+usage(entry,c.prefix):'')).slice(0,1900);
    try{await m.author.send({content,allowedMentions:{parse:[]}});}catch{await m.channel.send({content:'Invalid or unavailable text command. Try '+c.prefix+'help, or enable DMs for detailed errors.',allowedMentions:{parse:[]}}).catch(()=>{});}
  }
}
