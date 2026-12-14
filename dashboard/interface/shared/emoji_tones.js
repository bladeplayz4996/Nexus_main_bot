export const skinTones=['','🏻','🏼','🏽','🏾','🏿'];
export function applySkinTone(glyph,tone=''){
 if(!skinTones.includes(tone)||glyph.startsWith('<'))return glyph;
 if([...glyph.matchAll(/\p{Emoji_Modifier_Base}/gu)].length!==1)return glyph;
 const base=glyph.replace(/\p{Emoji_Modifier}/gu,'');
 return tone?base.replace(/(\p{Emoji_Modifier_Base})\uFE0F?/u,'$1'+tone):base;
}
