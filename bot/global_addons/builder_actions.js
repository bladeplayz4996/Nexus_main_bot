import {buttonCommandText,buttonDestination} from '../../shared/builder_button_actions.js';
import {AppError} from './error_logger.js';
import {parse} from './variable_parser.js';
const fail=m=>{throw new AppError(m)};
const obj=(x,fields)=>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!fields.includes(k)))fail('Invalid action row fields')};
export function actionRow(row,ctx={},index='0'){
 obj(row,['kind','buttons','menu']);const buttons=row.buttons??[];
 if(!Array.isArray(buttons)||buttons.length>5||(!buttons.length&&!row.menu)||buttons.length&&row.menu)fail('An action row requires 1–5 buttons or one select menu');
 const string=(x,n)=>{if(typeof x!=='string'||!x.trim()||x.length>n)fail('Invalid component label or value');const result=parse(x,ctx);if(!result.trim()||result.length>n)fail('Invalid rendered component text');return result};
 if(row.menu){
  const m=row.menu;obj(m,['placeholder','options','min','max']);if(!Array.isArray(m.options)||!m.options.length||m.options.length>25||!Number.isInteger(m.min)||!Number.isInteger(m.max)||m.min<1||m.max<m.min||m.max>m.options.length)fail('Choose 1–25 select options and valid selection limits');
  const options=m.options.map(o=>{obj(o,['label','value','description']);return {label:string(o.label,100),value:string(o.value,100),...(o.description?{description:string(o.description,100)}:{})}});
  if(new Set(options.map(o=>o.value)).size!==options.length)fail('Select menu values must be unique');
  return {type:1,components:[{type:3,custom_id:'nx:builder:select:'+index,placeholder:string(m.placeholder||'Choose an option',150),min_values:m.min,max_values:m.max,options}]};
 }
 return {type:1,components:buttons.map((b,i)=>{
  obj(b,['label','url','style','disabled','target','channelId','messageId','command']);
  const label=string(b.label,80),style=b.style??'link';if(b.disabled!==undefined&&typeof b.disabled!=='boolean')fail('Invalid disabled flag');
  const target=b.target??(style==='link'?'url':'ack');
  if(!['url','channel','message','command','ack'].includes(target))fail('Invalid button action');
  if(['url','channel','message'].includes(target)){if(style!=='link')fail('Use link style for navigation');let u;try{u=new URL(target==='url'?parse(b.url,ctx):buttonDestination(b,ctx['server.id']));if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error()}catch{fail('Invalid link URL')};return {type:2,style:5,label,url:u.href,disabled:!!b.disabled}}
  const styles={primary:1,secondary:2,success:3,danger:4};if(!Object.hasOwn(styles,style)||b.url)fail('Invalid interactive button');
  if(target==='command'){const command=buttonCommandText(b.command);if(!command||('nx:builder:run:'+index+':'+i+':'+encodeURIComponent(command)).length>100)fail('Enter a supported Nexus command (up to 70 encoded characters)');return {type:2,style:styles[style],label,custom_id:'nx:builder:run:'+index+':'+i+':'+encodeURIComponent(command),disabled:!!b.disabled};}
  return {type:2,style:styles[style],label,custom_id:'nx:builder:button:'+index+':'+i,disabled:!!b.disabled};
 })};
}
export function builderInteractive(nodes=[]){return nodes.some(n=>n.custom_id?.startsWith('nx:builder:')||builderInteractive(n.components??[])||(n.accessory&&builderInteractive([n.accessory])))}
export async function builderInteraction(i,execute){
 if(!i.guildId||i.message?.author?.id!==i.client.user.id||i.message.webhookId)return;
 if(i.isButton?.()&&i.customId.startsWith('nx:builder:run:')){const command=buttonCommandText(decodeURIComponent(i.customId.split(':').slice(5).join(':')));if(!command||!execute||i.component?.disabled)fail('Button command unavailable');return execute(i,command);}
 const c=i.component;const labels=i.isStringSelectMenu()?c.options.filter(o=>i.values.includes(o.value)).map(o=>o.label):[c.label];
 await i.reply({content:(i.isStringSelectMenu()?'Selected: ':'Pressed: ')+labels.join(', ').slice(0,1800),flags:64,allowedMentions:{parse:[]}});
}
