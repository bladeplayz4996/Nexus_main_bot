import {q} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {context,parse} from '../global_addons/variable_parser.js';
import {activeNicknamePanel,renderNickname} from '../../shared/auto_nickname.js';
export async function applyAutoNickname(member,old=null){
 if(!member.manageable||!member.guild.members.me?.permissions.has('ManageNicknames'))return;
 if(old&&!member.roles.cache.some(r=>!old.roles.cache.has(r.id)))return;
 const rows=(await q('record.list',[member.guild.id,'auto_nick_panels'])).rows;
 const panel=activeNicknamePanel(rows,member,old);
 let value=panel?renderNickname(panel,member,member.roles.cache.get(panel.role)):'';
 if(!rows.length&&!old){const legacy=await config(member.guild.id,'auto_nicks');if(legacy.enabled)value=parse(legacy.format,context(member.guild,member.user)).slice(0,32);}
 if(value&&value!==member.nickname)await member.setNickname(value,'Nexus automatic nickname');
}
