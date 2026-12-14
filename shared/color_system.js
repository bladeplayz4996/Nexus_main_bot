export const solidPresets=['#378BFF','#A78BFA','#EC4899','#F59E0B','#22C55E','#FFFFFF'];
export const gradientPresets=[['#38BDF8','#7C3AED'],['#FB7185','#FBBF24'],['#34D399','#06B6D4'],['#A78BFA','#F472B6'],['#F8FAFC','#64748B'],['#F97316','#DC2626']];
export const prismPresets=[['#F55FAF','#45D8FA'],['#B4F35C','#7C4DFF'],['#FDA4AF','#93C5FD'],['#FFD166','#EF476F'],['#50E3C2','#D946EF'],['#FF7A59','#69B8FF']];
export const normalizeHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toUpperCase():null;
export function hexToHsv(value){
  const hex=normalizeHex(value);if(!hex)throw new Error('Invalid HEX color');
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const v=Math.max(r,g,b),delta=v-Math.min(r,g,b);
  let h=0;
  if(delta) h=60*(v===r?(g-b)/delta:v===g?(b-r)/delta+2:(r-g)/delta+4);
  return [(h+360)%360,v?delta/v:0,v];
}
export function hsvToHex(h,s,v){
  h=((h%360)+360)%360;s=Math.max(0,Math.min(1,s));v=Math.max(0,Math.min(1,v));
  const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;
  const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return '#'+rgb.map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('').toUpperCase();
}

export const defaultCardPaint={mode:'solid',stops:['#102949','#513C98'],angle:110};
export function validCardPaint(p){
  return !!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).every(k=>['mode','stops','angle'].includes(k))&&
    ['solid','gradient','prism'].includes(p.mode)&&Array.isArray(p.stops)&&p.stops.length>=2&&p.stops.length<=8&&p.stops.every(normalizeHex)&&Number.isInteger(p.angle)&&p.angle>=0&&p.angle<=359;
}
export function paintCSS(p){
  if(!validCardPaint(p)||p.mode==='solid')return null;
  return 'linear-gradient('+p.angle+'deg,'+p.stops.join(',')+')';
}
