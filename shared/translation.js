// Shared by the Discord manifest, runtime, preference selector and standalone registration.
export const translationLanguages=Object.freeze([
 ['en','English'],['hi','Hindi'],['es','Spanish'],['ar','Arabic'],['fr','French'],
 ['zh-CN','Chinese (Simplified)'],['ja','Japanese'],['ko','Korean'],['de','German'],
 ['pt','Portuguese'],['ru','Russian'],['it','Italian'],['bn','Bengali'],['ur','Urdu'],
 ['pa','Punjabi'],['ta','Tamil'],['te','Telugu'],['mr','Marathi'],['gu','Gujarati'],
 ['tr','Turkish'],['id','Indonesian'],['nl','Dutch'],['vi','Vietnamese'],['th','Thai'],['uk','Ukrainian']
].map(([value,name])=>Object.freeze({name,value})));
export const defaultTranslationLanguage='en';
export const translationLanguage=value=>translationLanguages.find(x=>x.value===value);
export const translationDescription='Translate text or manage your preferred translation language.';
export const translationOptions=[
 {type:1,name:'now',description:'Translate a word, phrase or message to a selected language.',options:[
  {type:3,name:'word',description:'Word, phrase or message to translate',required:true,max_length:2000},
  {type:3,name:'language',description:'Choose the target language',required:true,choices:translationLanguages.map(x=>({...x}))}
 ]},
 {type:1,name:'setting',description:'Choose your preferred language for mention-reply translation.',options:[]}
];
export function mentionTranslation(content,botId){
 if(!/^\d{17,22}$/.test(String(botId)))return false;
 return new RegExp('^(?:<@!?'+botId+'>\\s*(?:t|translate)|(?:t|translate)\\s*<@!?'+botId+'>)$','i').test(String(content??'').trim());
}
export function translationMenu(userId,language=defaultTranslationLanguage){
 const current=translationLanguage(language)??translationLanguage(defaultTranslationLanguage);
 return {embeds:[{title:'Translation settings',description:'**Preferred language:** '+current.name+'\n\nReply to a message using `@Nexus t` or `@Nexus translate` to translate its text into your preferred language.\n\nTranslation is sent to the configured provider when requested. Availability and accuracy vary by language.',color:0x38bdf8}],components:[{type:1,components:[{type:3,custom_id:'nx:translate:language:'+userId,placeholder:'Choose preferred language',min_values:1,max_values:1,options:translationLanguages.map(({name,value})=>({label:name,value,default:value===current.value}))}]}],allowedMentions:{parse:[]}};
}
