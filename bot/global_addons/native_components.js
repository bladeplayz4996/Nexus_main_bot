// A bounded, serializable editor model, not arbitrary Discord component JSON.
// Only stateless link buttons are accepted; managed bot interactions keep their own handlers.
import {actionRow,builderInteractive} from './builder_actions.js';
import { AppError } from './error_logger.js';
import { parse } from './variable_parser.js';
import { libraryId,externalImageURL } from '../../shared/image_sources.js';
const fail=m=>{throw new AppError(m)};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,allowed)=>{if(!object(v)||Object.keys(v).some(k=>!allowed.includes(k)))fail('Invalid component fields')};
export function nativeComponents(blocks,ctx,{classic=false,mentions=true,content='',imageId=''}={}){
 if(!Array.isArray(blocks)||blocks.length>8)fail('Maximum 8 top-level components');
 let count=0,total=0,explicitMention=false, rowIndex=0;
 const text=(v,max,required=true)=>{
  if(typeof v!=='string'||v.length>max)fail('Invalid component text');
  if(v.includes('{user.mention}'))explicitMention=true;
  let result=parse(v,ctx);if(result.length>max||required&&!result.trim())fail('Component text cannot be empty or exceed '+max+' characters');
  total+=result.length;return result;
 };
 const media=v=>{
  if(typeof v!=='string'||v.length>2048)fail('Invalid media URL');
  if(v==='{announcement.image}'&&ctx['announcement.image']==='attachment://nexus-member.png')return ctx['announcement.image'];
  const parsed=parse(v,ctx);if(v==='{announcement.image}'&&!parsed)return '';
  if(libraryId(parsed))return parsed;
  const address=externalImageURL(parsed);if(!address)fail('Use public HTTPS media or a library image');return address;
 };
 const link=b=>{keys(b,['label','url']);let address;try{address=new URL(parse(b.url,ctx));if(!['http:','https:'].includes(address.protocol)||address.username||address.password)throw Error()}catch{fail('Invalid link URL')};return {type:2,style:5,label:text(b.label,80),url:address.href}};
 const display=value=>({type:10,content:value});
 const walk=(list,nested=false)=>{
  if(!Array.isArray(list)||list.length>8)fail('Maximum 8 blocks per container');
  return list.flatMap(b=>{
   if(!object(b))fail('Invalid component');count++;
   if(b.kind==='container'){
    if(nested)fail('Containers cannot be nested');keys(b,['kind','color','blocks']);
    if(!/^#[0-9a-f]{6}$/i.test(b.color))fail('Invalid container color');
    const children=walk(b.blocks,true);if(!children.length)fail('Container cannot be empty');
    return [{type:17,accent_color:parseInt(b.color.slice(1),16),components:children}];
   }
   if(b.kind==='text'){keys(b,['kind','text']);return [display(text(b.text,4000))]}
   if(b.kind==='separator'){keys(b,['kind','divider','spacing']);if(typeof b.divider!=='boolean'||![1,2].includes(b.spacing))fail('Invalid separator');return [{type:14,divider:b.divider,spacing:b.spacing}]}
   if(b.kind==='action'){const row=actionRow(b,ctx,String(rowIndex++));count+=row.components.length;return [row]}
   if(b.kind==='section'){keys(b,['kind','text','button','image']);if(!!b.button===!!b.image)fail('Choose one section accessory');const accessory=b.button?link(b.button):{type:11,media:{url:media(b.image)}};if(accessory.type===11&&!accessory.media.url)return [display(text(b.text,1000))];count+=2;return [{type:9,components:[display(text(b.text,1000))],accessory}]}
   if(b.kind==='gallery'){keys(b,['kind','items']);if(!Array.isArray(b.items)||!b.items.length||b.items.length>10)fail('Choose 1–10 gallery images');const items=b.items.flatMap(i=>{keys(i,['url','description','spoiler']);if(typeof i.spoiler!=='boolean')fail('Invalid spoiler flag');const u=media(i.url);const description=text(i.description??'',1024,false);return u?[{media:{url:u},...(description?{description}:{}),spoiler:i.spoiler}]:[]});return items.length?[{type:12,items}]:[]}
   fail('Unsupported component type');
  });
 };
 let components=walk(blocks);
 const parsed=text(content,2000,false);
 if(parsed)components.unshift(display(parsed));
 const id=String(ctx['user.id']??''),mention='<@'+id+'>',allowed=mentions&&explicitMention&&/^\d{17,22}$/.test(id)&&ctx['user.mention']===mention;
 if(allowed&&!JSON.stringify(components).includes(mention))components.unshift(display(mention));
 if(total>6000||count+(parsed?1:0)>34)fail('Component layout exceeds the message budget');
 if(!components.length&&!imageId)fail('Message cannot be empty');
 const allowedMentions={parse:[],repliedUser:false,...(allowed?{users:[id]}:{})};
 if(!classic)return {flags:32768,components,allowedMentions};
 if(builderInteractive(components))fail('Interactive action rows require Components mode; managed panels have their own controls');
 // Interactive role/ticket/giveaway panels need standard Discord messages. A
 // classic conversion retains content and link buttons, with safe bounded media.
 const texts=[],embeds=[],links=[];
 const flatten=nodes=>nodes.forEach(n=>{if(n.type===17)flatten(n.components);else if(n.type===10)texts.push(n.content);else if(n.type===9){flatten(n.components);if(n.accessory.type===2)links.push(n.accessory);else if(n.accessory.media.url!=='attachment://nexus-member.png')embeds.push({image:{url:n.accessory.media.url}})}else if(n.type===12)n.items.forEach(i=>{if(i.media.url!=='attachment://nexus-member.png'){if(i.spoiler)fail('Spoiler gallery requires Components mode');embeds.push({image:{url:i.media.url},...(i.description?{description:i.description}:{})})}});else if(n.type===1)links.push(...n.components)});
 flatten(components);
 let plain=texts.join('\n\n');if(allowed&&!plain.includes(mention))plain=mention+'\n'+plain;
 if(plain.length>2000||embeds.length>10||links.length>5)fail('This interactive panel requires a smaller standard message');
 return {content:plain,embeds,...(links.length?{components:[{type:1,components:links}]}:{}),allowedMentions};
}
