import {translationLanguage} from '../../shared/translation.js';
import {inferTranslationSource,translationChunks,decodeTranslation} from '../../shared/translation_text.js';
const maximum=2000;
export async function requestTranslation(input,target,{fetchImpl=globalThis.fetch,googleKey=process.env.NEXUS_GOOGLE_TRANSLATE_KEY??'',providerTimeout=9000}={}){
 const value=String(input??'').trim();
 if(!value||value.length>maximum)throw Error('Enter between 1 and 2000 characters of text.');
 if(!translationLanguage(target))throw Error('Choose an available target language.');
 const signal=AbortSignal.timeout(Math.max(providerTimeout,1000));
 async function json(url,init={}){
  let r;
  try{r=await fetchImpl(url,{...init,redirect:'error',signal,headers:{Accept:'application/json',...init.headers}});}catch{throw Error('Translation provider is temporarily unavailable.');}
  if(!r.ok)throw Error(r.status===429?'Translation provider rate limit reached. Try again later.':'Translation provider is temporarily unavailable.');
  let body;try{body=await r.text();if(body.length>1000000)throw Error();return JSON.parse(body);}catch{throw Error('The translation provider returned an invalid response.');}
 }
 if(googleKey.trim()){
  const r=await json('https://translation.googleapis.com/language/translate/v2',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':googleKey.trim()},body:JSON.stringify({q:value,target,format:'text'})});
  const t=r?.data?.translations?.[0];
  if(typeof t?.translatedText!=='string'||!t.translatedText.trim())throw Error('Translation unavailable for this text.');
  return {text:decodeTranslation(t.translatedText),source:t.detectedSourceLanguage??'unknown',target,provider:'Google Cloud Translation',method:'automatic'};
 }
 const {code,method}=inferTranslationSource(value);
 if(code===target){
  return {text:value,source:code,target,provider:'Local language estimate',method,unchanged:true};
 }
 const chunks=translationChunks(value),out=[];
 if(chunks.length>18)throw Error('Text is too long for the public provider. Try a shorter message.');
 for(const chunk of chunks){
  const r=await json('https://api.mymemory.translated.net/get?'+new URLSearchParams({q:chunk,langpair:code+'|'+target}));
  if(r.responseStatus!==200||r.quotaFinished||typeof r.responseData?.translatedText!=='string'||!r.responseData.translatedText.trim())throw Error('Public translation unavailable or quota reached. Try again later.');
  out.push(decodeTranslation(r.responseData.translatedText));
 }
 return {text:out.join(' '),source:code,target,provider:'MyMemory',method};
}
