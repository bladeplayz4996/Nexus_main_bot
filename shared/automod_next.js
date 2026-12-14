import {defaultCategories} from './blocklist_library.js';
// NEXUS configuration schema shared by server validation, UI and runtime.
const bool=(label,def=false,description='')=>({label,type:'boolean',default:def,description});
const num=(label,def,min,max,description='')=>({label,type:'number',default:def,min,max,description});
const dec=(label,def,min=0,max=1000)=>({label,type:'decimal',default:def,min,max});
const choice=(label,def,choices)=>({label,type:'select',default:def,choices});
const list=(label,kind)=>({label,type:'automod_list',kind,default:[]});
const action=()=>choice('Trigger action','warn',['report','warn','timeout','delete']);
const duration=(label,def=0)=>({...num(label,def,0,2419200),base:'s',units:['d','h','m','s']});
export const autoModFields={configured:bool('Use new AutoMod'),enabled:bool('Use the AutoMod module'),antiSpam:bool('Use anti-spam',true),webhookMonitor:bool('Monitor unwhitelisted webhooks',true),autoTimeout:bool('Use automatic timeouts',true),regularDuration:duration('Regular strike duration',120),capDuration:duration('CAP strike duration',600),multiply:bool('Multiply timeouts'),multiplier:dec('Timeout multiplier',2,1,5),threshold:dec('Max heat',100,1,1000),decay:dec('Heat degradation per second',5),reset:bool('Reset heat after punishment',true),incidentChannel:{label:'Incident log channel',type:'channel',default:''}};
const card=(title,...keys)=>({title,keys});
export const autoModSections={General:[card('Status','enabled','antiSpam','webhookMonitor'),card('Auto Timeouts','autoTimeout','regularDuration','capDuration','multiply','multiplier'),card('Heat Settings','threshold','decay','reset'),card('Incident logging','incidentChannel')]};
const make=(id,title,description,weight,on=true,ownAction=true,extras={})=>{
 autoModFields[id+'Enabled']=bool('Status',on,description);
 autoModFields[id+'Heat']=dec('Heat added (%)',weight);
 const keys=[id+'Enabled',id+'Heat'];
 for(const [suffix,field] of Object.entries(extras)){autoModFields[id+suffix]=field;keys.push(id+suffix)}
 if(ownAction){autoModFields[id+'Action']=action();autoModFields[id+'Duration']=duration('Action duration (0 uses default)');keys.push(id+'Action',id+'Duration')}
 return card(title,...keys);
};
export const filterCards={
 'Text Spam':[
 make('regular','Regular Message','Consider normal messages.',10,true),
 make('similar','Similar Message','Consider similar messages.',20,true,true,{Ratio:dec('Similarity ratio',0.9,0,1)}),
 make('emoji','Emojis','Consider emojis in messages.',9,false),
 make('newline','New Lines','Consider newlines in messages.',5,false),
 make('zalgo','Zalgo','Consider excessive combining characters in messages.',10,true),
 make('characters','Characters','Consider characters in messages.',0.1,false,true,{UpperHeat:dec('Heat added (uppercase %)',10)}),
 make('suspicion','Suspicion','Consider messages sent by suspicious members.',12,true),
 make('inactive','Inactive Channel','Consider messages in an inactive channel.',25,false,true,{Window:duration('Inactivity threshold',3600)})
 ],
 'Mention Spam':[
 card('General','mentionEnabled','mentionAction','mentionDuration','mentionCap'),
 make('userMention','@User Mentions','Consider user mentions.',1,true,false),
 make('roleMention','@Role Mentions','Consider role mentions.',2,true,false),
 make('everyone','@Everyone Mentions','Consider @everyone or @here mentions.',50,true,false)],
 'Attachment Spam':[
 card('General','attachmentEnabled','attachmentAction','attachmentDuration'),
 make('embed','Embeds','Consider embed messages.',0.01,true,false),
 make('image','Images','Consider image messages.',0.01,true,false),
 make('file','Files','Consider file messages.',20,true,false),
 make('link','Links','Consider links in messages.',2,true,false),
 make('sticker','Stickers','Consider stickers in messages.',0.01,true,false)],
 'Link Blacklist':[
 make('invite','Invite Links','Track invite links to other servers.',100,false),
 make('malicious','Malicious Links','Detect known malicious websites in messages.',100,true,true,{Scam:bool('Detect Nitro/Steam scam links',true)}),
 make('nsfw','NSFW Links','Detect known adult websites in messages.',100,true,true,{Shortener:bool('Inspect supported shortened links')}),
 make('domain','Link Blacklist','Flag blocked domains found in messages.',100,true,true,{List:list('Links','domains')})],
 'Word Blocklist':[make('word','Word Blocklist','Detect blocked words found in messages.',20,true,true,{Profane:bool('Use Nexus profanity list',true),Vulgar:bool('Use Nexus vulgar word list',true),Racist:bool('Use Nexus discriminatory slur list',true)}),card('Strict Words','strictWords'),card('Wildcard Words','wildcardWords')]
};
Object.assign(autoModFields,{wordLibraryEnabled:bool('Use Nexus built-in lib',true),domainLibraryEnabled:bool('Use Nexus built-in lib',false),wordLibraryCategories:{type:'blocklist_categories',kind:'word',default:defaultCategories.word},domainLibraryCategories:{type:'blocklist_categories',kind:'domain',default:defaultCategories.domain},wordLibraryExcluded:{type:'blocklist_exclusions',kind:'word',default:[]},domainLibraryExcluded:{type:'blocklist_exclusions',kind:'domain',default:[]},mentionEnabled:bool('Status',true,'Consider mentions found in messages.'),mentionAction:action(),mentionDuration:duration('Action duration (0 uses default)'),mentionCap:num('Hour cap',50,0,10000),attachmentEnabled:bool('Status',true,'Consider attachments found in messages.'),attachmentAction:action(),attachmentDuration:duration('Action duration (0 uses default)'),strictWords:list('Add word','words'),wildcardWords:list('Add wildcard word','words')});
autoModFields.charactersHeat.label='Heat added (lowercase %)';
const timeoutDefault=['emoji','newline','suspicion','inactive'];for(const k of timeoutDefault)autoModFields[k+'Action'].default='timeout';
export const whitelistCards={};
for(const [id,title] of [['spam','Spam'],['invite','Invite Links'],['mentions','Mentions'],['everyone','@everyone']]){
 whitelistCards[title]=[];
 for(const [suffix,label,kind] of [['Members','Members','members'],['Roles','Roles','roles'],['Channels','Channels','channels'],['Categories','Categories','categories'],['Webhooks','Webhooks','webhooks']]){
  const key='allow'+id+suffix;autoModFields[key]=list(label,kind);whitelistCards[title].push(card(label,key));
 }
}
export const autoModDefaults=()=>Object.fromEntries(Object.entries(autoModFields).map(([k,v])=>[k,structuredClone(v.default)]));
export const nativePresets=[
 [6,'Block Words in Member Profile Names'],[5,'Block Mention Spam'],[4,'Block Commonly Flagged Words'],[3,'Block Suspected Spam Content'],[1,'Block Custom Words']
];
export const nativeActionLabels={1:'Block message',2:'Send alert',3:'Timeout user',4:'Block member interactions'};
export function nativeDraft(type){
 return {name:nativePresets.find(([id])=>id===type)?.[1]??'New rule',trigger_type:type,event_type:type===6?2:1,enabled:false,trigger_metadata:type===5?{mention_total_limit:3,mention_raid_protection_enabled:true}:type===4?{presets:[1,2,3],allow_list:[]}:type===1||type===6?{keyword_filter:[],regex_patterns:[],allow_list:[]}: {},actions:[{type:type===6?4:1,metadata:{}}],exempt_roles:[],exempt_channels:[],nexus:{action:'none',duration:120,channel:''}};
}
