import './card_font_config.js';
import {readFileSync} from 'node:fs';
const ranges=JSON.parse(readFileSync(new URL('../assets/unicode-font-coverage.json',import.meta.url),'utf8'));
const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
export const graphemes=value=>Array.from(segmenter.segment(String(value??'')),x=>x.segment);
export function truncateCardText(value,max){
 const units=graphemes(value);
 return units.slice(0,max).join('');
}
export function supportedCardScalar(cp){
 let left=0,right=ranges.length-1;
 while(left<=right){const mid=(left+right)>>1,[a,b]=ranges[mid];if(cp<a)right=mid-1;else if(cp>b)left=mid+1;else return true;}
 return false;
}
// Avoid Pango's missing-glyph hexadecimal boxes. Preserve emoji joiners,
// variation selectors and combining sequences; replace only unrenderable scalars.
export function cardText(value){
 let out='';
 for(const ch of String(value??'')){
  const cp=ch.codePointAt(0);
  if(cp===9||cp===10||cp===13){out+=' ';continue}
  if(cp<32||cp===127||cp>=0xd800&&cp<=0xdfff||cp===0xfffe||cp===0xffff)continue;
  if(cp===0x200c||cp===0x200d||cp>=0xfe00&&cp<=0xfe0f||cp>=0xe0100&&cp<=0xe01ef||cp>=0xe0020&&cp<=0xe007f){out+=ch;continue}
  // Directional/format controls do not display and can spoof names; retain actual letters.
  if(/\p{Cf}/u.test(ch))continue;
  out+=supportedCardScalar(cp)?ch:'�';
 }
 return out;
}
export function xmlCardText(value){
 return cardText(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}
