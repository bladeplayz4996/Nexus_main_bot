import { AppError } from './error_logger.js';
const keys=['disabled','parse','roles','users','repliedUser'];
export const mentionDefaults={disabled:false,parse:[],roles:[],users:[],repliedUser:false};
export function validateMentionSettings(value){
 if(value===undefined)return;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))throw new AppError('Invalid allowed mentions');
 const v={...mentionDefaults,...value};if(typeof v.disabled!=='boolean'||typeof v.repliedUser!=='boolean'||!Array.isArray(v.parse)||v.parse.some(x=>!['users','roles','everyone'].includes(x))||new Set(v.parse).size!==v.parse.length)throw new AppError('Invalid mention options');
 for(const k of ['roles','users'])if(!Array.isArray(v[k])||v[k].length>100||new Set(v[k]).size!==v[k].length||v[k].some(x=>typeof x!=='string'||!/^\d{17,22}$/.test(x)))throw new AppError('Choose up to 100 distinct Discord IDs');
 return v;
}
export function builderMentions(value,{mass=false}={}){
 const v=validateMentionSettings(value);if(!v)return undefined;
 if(v.disabled)return {parse:[],repliedUser:false};
 if(!mass&&(v.parse.includes('everyone')||v.parse.includes('roles')||v.roles.length))throw new AppError('Mention Everyone permission is required for role or mass notifications',403);
 return {parse:v.parse.filter(x=>!(['roles','users'].includes(x)&&v[x].length)),...(v.roles.length?{roles:v.roles}:{}),...(v.users.length?{users:v.users}:{}),repliedUser:v.repliedUser};
}
