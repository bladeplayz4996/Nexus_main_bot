import {requireThat} from '../commands/common.js';
import {config} from '../global_addons/config_service.js';
import {hybridSupported,securePrefixPath} from '../global_addons/hybrid_commands.js';
import {publicConfig,httpsLink} from '../../dashboard/api/public_config.js';
const descriptions={Moderation:'Member safety and moderation tools',Economy:'Nexus Coins and rewards',Fun:'Games, memes and entertainment',Utilities:'Everyday tools and information',Leveling:'XP, ranks and leaderboards',Information:'Member, channel and server information',Statistics:'Recorded community activity'};
const trim=(v,n)=>String(v??'').slice(0,n);
function leaves(c,opts=c.options??[],parts=[c.name]){
 const children=opts.filter(o=>[1,2].includes(o.type));
 return children.length?children.flatMap(o=>leaves(c,o.options??[],[...parts,o.name])):[{parts,opts,description:parts.length>1?findDescription(c,parts.slice(1)):c.description}];
}
function findDescription(c,path){let opts=c.options??[],d=c.description;for(const p of path){const o=opts.find(x=>x.name===p);if(!o)break;d=o.description??d;opts=o.options??[];}return d;}
const button=(label,id,style=2,disabled=false)=>({type:2,style,label,custom_id:id,disabled});
export function helpDirectory(commands,owner,category='Home',requestedPage=0,{mode='slash',prefix='!',root='',env=process.env}={}){
 const groups=[...new Set([...commands.values()].map(c=>c.category))],selected=groups.includes(category)?category:'Home',gi=groups.indexOf(selected);
 const textMode=mode==='text',m=textMode?'t':'s',marker=textMode?prefix:'/';
 const cmdList=[...commands.values()].filter(c=>selected==='Home'||c.category===selected).filter(c=>!textMode||leaves(c).some(l=>hybridSupported(l.parts.join('.'))));
 const selectedRoot=cmdList.find(c=>c.name===root);
 const syntax=l=>'`'+marker+l.parts.join(' ')+(textMode&&securePrefixPath(l.parts.join('.'))?'':l.opts.length?' '+l.opts.map(o=>o.required?'<'+o.name+'>':'['+o.name+']').join(' '):'')+'`';
 let lines=[];
 if(selected==='Home'&&!selectedRoot){
  lines=['Explore Nexus commands by category. Switch between slash and your configured text prefix.','', '**Quick start**',...['help','avater','info','rank','daily','meme','stats','ping'].map(n=>cmdList.find(c=>c.name===n)).filter(Boolean).map(c=>'`'+marker+c.name+'` — '+c.description)];
 }else{
  for(const c of selectedRoot?[selectedRoot]:cmdList){
   const list=leaves(c).filter(l=>!textMode||hybridSupported(l.parts.join('.')));
   if(list.length>1)lines.push('**'+marker+c.name+'**');
   for(const l of list)lines.push(syntax(l)+' — '+l.description+(textMode&&securePrefixPath(l.parts.join('.'))?' (private form)':''));
   lines.push('');
  }
 }
 const pages=[];let page='';
 for(const line of lines){if(page.length+line.length>3400){pages.push(page);page='';}page+=line+'\n';}if(page||!pages.length)pages.push(page||'No matching commands.');
 const pageIndex=Math.max(0,Math.min(Number.isInteger(requestedPage)?requestedPage:0,pages.length-1));
 const rootPage=Math.floor(Math.max(0,cmdList.findIndex(c=>c.name===selectedRoot?.name))/24);
 const selectRootPage=selectedRoot?rootPage:Math.min(pageIndex,Math.max(0,Math.ceil(cmdList.length/24)-1));
 const base='nx:help:'+owner+':';
 const components=[{type:1,components:[{type:3,custom_id:base+'category:'+m,placeholder:'Choose a category',options:['Home',...groups].slice(0,25).map(x=>({label:x,value:x,description:trim(x==='Home'?'Popular commands and first steps':descriptions[x]??'Browse '+x.toLowerCase()+' commands',100),default:x===selected}))}]}];
 if(pages.length>1)components.push({type:1,components:[button('Previous',base+'page:'+m+':'+gi+':'+(pageIndex-1)+':'+(selectedRoot?.name??'-'),2,pageIndex===0),button('Next',base+'page:'+m+':'+gi+':'+(pageIndex+1)+':'+(selectedRoot?.name??'-'),2,pageIndex===pages.length-1)]});
 if(selected!=='Home'&&cmdList.length)components.push({type:1,components:[{type:3,custom_id:base+'root:'+m+':'+gi,placeholder:'Explore commands in this category',options:[{label:'All commands',value:'-',default:!selectedRoot},...cmdList.slice(selectRootPage*24,selectRootPage*24+24).map(c=>({label:trim(marker+c.name,100),value:c.name,description:trim(c.description,100),default:c.name===selectedRoot?.name}))]}]});
 const website=publicConfig(env),dashboard=httpsLink(env.PUBLIC_URL);
 const actions=[button('Slash',base+'mode:s:'+gi, textMode?2:1),button('Text',base+'mode:t:'+gi,textMode?1:2)];
 if(dashboard)actions.push({type:2,style:5,label:'Dashboard',url:dashboard});
 if(dashboard)actions.push({type:2,style:5,label:'Features',url:new URL(website.featuresUrl,dashboard).href});
 if(website.supportUrl)actions.push({type:2,style:5,label:'Support',url:website.supportUrl});
 components.push({type:1,components:actions});
 const description=pages[pageIndex]+(textMode?'\nText commands are visible in chat; private replies arrive in DMs. Never type secrets.':'');
 return {embeds:[{title:'Nexus V17.1.0 · '+(selectedRoot?marker+selectedRoot.name:selected==='Home'?'Command guide':selected),description,color:0x378bff,footer:{text:cmdList.length+' command groups · Page '+(pageIndex+1)+' of '+pages.length+' · '+(textMode?'Text: '+prefix:'Slash')+' · [optional] <required>'}}],components,allowedMentions:{parse:[]}};
}
export async function helpInteraction(i){
 const [,action,owner,op,m,g,p,r]=i.customId.split(':');
 requireThat(action==='help'&&owner===i.user.id,'Open your own /help to browse categories.');
 const commands=i.client.nexusCommands,groups=[...new Set([...commands.values()].map(c=>c.category))];
 const deferred=Boolean(i.guildId&&i.deferUpdate&&i.editReply);if(deferred)await i.deferUpdate();
 const prefix=i.guildId?(await config(i.guildId,'settings')).prefix||'!':'!';
 let category='Home',page=0,root='',mode=m==='t'?'text':'slash';
 if(op==='category')category=i.values?.[0];
 else if(op==='root'){category=groups[Number(g)];root=i.values?.[0];}
 else if(op==='page'){category=groups[Number(g)]??'Home';page=Number(p);root=r;}
 else if(op==='mode')category=groups[Number(g)]??'Home';
 // Old messages remain usable after deployment.
 else if(op===undefined)category=i.values?.[0];
 else {category=groups[Number(op)];page=Number(m);mode='slash';}
 requireThat(category==='Home'||groups.includes(category),'This help page is no longer available.');
 const payload=helpDirectory(commands,owner,category,page,{mode,prefix,root});
 return deferred?i.editReply(payload):i.update(payload);
}
