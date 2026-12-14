import {panelDefaults,emojiKey} from '../../shared/engagement_panel_settings.js';
import {AppError} from '../global_addons/error_logger.js';
import {validateTemplate} from '../global_addons/embed_renderer.js';
export function validateEngagementPanel(g,k,input){
 const d=panelDefaults(k,input);
 const fail=x=>{throw new AppError(x)};
 const channel=(id,types)=>types.includes(g.channels.cache.get(id)?.type);
 const bool=(keys)=>{for(const key of keys)if(typeof d[key]!=='boolean')fail('Invalid '+key)};
 const integer=(key,min,max)=>{if(!Number.isInteger(d[key])||d[key]<min||d[key]>max)fail('Invalid '+key)};
 if(typeof d.name!=='string'||!d.name.trim()||d.name.length>100)fail('Panel name must contain 1–100 characters');
 bool(['enabled']);
 if(k==='temporary_voice_panels'){
  if(!channel(d.hub,[2]))fail('Choose a voice trigger channel');
  if(d.category&&!channel(d.category,[4]))fail('Choose a valid category');
  if(typeof d.template!=='string'||!d.template.trim()||d.template.length>100)fail('Channel name must contain 1–100 characters');
  integer('limit',0,99);return d;
 }
 if(!channel(d.channel,[0,5]))fail('Choose a text or announcement channel');
 if(!Array.isArray(d.emojis)||d.emojis.length>5||new Set(d.emojis.map(emojiKey)).size!==d.emojis.length||d.emojis.some(e=>typeof e!=='string'||!e||e.length>100))fail('Select up to five distinct emojis');
 integer('threshold',1,1000);integer('minAge',0,525600);integer('maxAge',0,525600);
 if(d.maxAge&&d.minAge>d.maxAge)fail('Maximum message age must be at least the minimum');
 bool(['selfReact','includeRepost','autoRemove','stack','botReact','singleEmoji','skipBots']);
 for(const key of ['roleMode','channelMode'])if(!['only','except'].includes(d[key]))fail('Invalid scope');
 if(!Array.isArray(d.roles)||d.roles.length>100||d.roles.some(x=>!g.roles.cache.has(x)))fail('Choose valid server roles');
 if(!Array.isArray(d.channels)||d.channels.length>100||d.channels.some(x=>!channel(x,[0,5,4,10,11,12,15])))fail('Choose valid channels or categories');
 validateTemplate(d.message);return d;
}
