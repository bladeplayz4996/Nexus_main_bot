import {registry,memberCardFieldKeys} from '../../bot/global_addons/config_registry.js';
import {validate} from '../../bot/global_addons/config_service.js';
import {AppError} from '../../bot/global_addons/error_logger.js';
import {context,parse} from '../../bot/global_addons/variable_parser.js';
import {renderWelcome} from '../../bot/features/member_cards.js';
import {renderRankCard} from '../../bot/features/rank_card.js';

const modules = new Set(['welcome_image','welcome_dm','rank_card','leave','ban','boost','server_tag','role_reward']);

// A read-only render does not need a live destination channel, enabled flag,
// delivery mode, or a valid message draft. Project only registered appearance
// fields. The normal configuration save validator remains strictly unchanged.
export function validateCardPreview(module,value,guild){
  if(!modules.has(module))throw new AppError('Unknown card');
  if(!value||typeof value!=='object'||Array.isArray(value))throw new AppError('Invalid card configuration');
  const fields=registry[module].fields;
  const keys=module==='rank_card'?Object.keys(fields):memberCardFieldKeys;
  const appearance=Object.fromEntries(keys.filter(k=>Object.hasOwn(fields,k)&&Object.hasOwn(value,k)).map(k=>[k,value[k]]));
  return validate(module,appearance,guild);
}

export async function renderCardPreview(module,value,guild,user){
  const c=validateCardPreview(module,value,guild);
  if(module==='rank_card'&&(c.layout!=='legacy'||c.layoutMode==='custom'&&c.customDesign)){
    return renderRankCard(user,c,{rank:1,level:33,earned:3800,required:6700},guild.id);
  }
  const ctx=context(guild,user,null,{level:12,xp:15800,rank:4});
  return renderWelcome(user,{...c,cardMessage:parse(c.cardMessage,ctx)},parse(c.title,ctx),parse(c.subtitle,ctx),undefined,guild.id,module==='rank_card'?0.45:null);
}
