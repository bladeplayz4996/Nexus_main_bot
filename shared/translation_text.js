// Fallback language inference for MyMemory (which requires explicit source and target).
// A configured automatic-detection provider is preferred, particularly for short/mixed Latin text.
const patterns=[
 ['ja',/[\p{Script=Hiragana}\p{Script=Katakana}]/u],['ko',/\p{Script=Hangul}/u],
 ['zh-CN',/\p{Script=Han}/u],['bn',/\p{Script=Bengali}/u],['pa',/\p{Script=Gurmukhi}/u],
 ['gu',/\p{Script=Gujarati}/u],['ta',/\p{Script=Tamil}/u],['te',/\p{Script=Telugu}/u],['th',/\p{Script=Thai}/u],
 ['mr',/(?:आहे|आणि|नाही|तुम्ही|माझे|मला|काय)/u],['hi',/\p{Script=Devanagari}/u],
 ['ur',/[ٹڈڑںھہے]/u],['ar',/\p{Script=Arabic}/u],['uk',/[іїєґ]/iu],['ru',/\p{Script=Cyrillic}/u]
];
const markers={
 en:'hello hi hey thanks please the and are you your what how this that have can would good morning i am is do not want need yes no',
 es:'hola gracias buenos buenas días cómo estás qué porque quiero para por favor español una el los las que estoy eres',
 fr:'bonjour salut merci comment ça vous être avec pour pourquoi français je suis une des les est pas très',
 de:'hallo danke guten morgen wie bist du bitte deutsch ich nicht und der die das für haben schön',
 pt:'olá obrigado obrigada bom dia você está não português uma para com que muito tudo',
 it:'ciao grazie buongiorno come stai italiano voglio sono per che degli della una non',
 nl:'hallo dankjewel bedankt goedemorgen hoe gaat nederlands ik ben het een niet voor',
 tr:'merhaba teşekkür günaydın nasılsın türkçe ben sen bir için değil çok',
 id:'halo terima kasih selamat pagi apa kabar bahasa indonesia saya kamu tidak yang dan',
 vi:'xin chào cảm ơn bạn tiếng việt không tôi là một và chúc',
 hi:'namaste namaskar shukriya kaise kya hai hain nahi mujhe tum aap mera meri krna karo karna chahiye bhai acha accha theek'
};
export function inferTranslationSource(value){
 const t=String(value??'').normalize('NFC').toLowerCase();
 for(const [code,pattern] of patterns)if(pattern.test(t))return {code,method:'script'};
 const words=t.match(/[\p{L}\p{M}]+/gu)??[];
 const scores=Object.entries(markers).map(([code,list])=>({code,score:words.reduce((n,w)=>n+(list.split(' ').includes(w)?1:0),0)})).sort((a,b)=>b.score-a.score);
 const best=scores[0],next=scores[1];
 return best.score>0&&best.score>next.score?{code:best.code,method:'estimated'}:{code:'en',method:'assumed'};
}
// MyMemory limits each request to 500 UTF-8 bytes (not 500 JS characters).
export function translationChunks(value,limit=500){
 const text=String(value??'').trim(),encoder=new TextEncoder(),out=[];
 let chunk='',len=0;
 for(const token of text.match(/\S+\s*|\s+/gu)??[]){
  const bytes=encoder.encode(token).length;
  if(bytes<=limit){if(len+bytes>limit){out.push(chunk.trim());chunk='';len=0;}chunk+=token;len+=bytes;continue;}
  for(const cp of token){const size=encoder.encode(cp).length;if(len+size>limit){out.push(chunk.trim());chunk='';len=0;}chunk+=cp;len+=size;}
 }
 if(chunk.trim())out.push(chunk.trim());
 return out.filter(Boolean);
}
export function decodeTranslation(value){
 return String(value??'').replace(/&(?:#(\d+)|#x([a-f0-9]+)|amp|lt|gt|quot|apos|nbsp);/gi,(all,decimal,hex)=>{
  if(decimal||hex){const n=decimal?Number(decimal):parseInt(hex,16);return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):all;}
  return ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '})[all.toLowerCase()]??all;
 });
}
