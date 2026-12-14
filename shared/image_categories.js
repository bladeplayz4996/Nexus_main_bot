import {validCardPaint} from './color_system.js';
export const defaultImageCategories=Object.freeze(['general','avatar','background','banner','gradient','prism']);
export const imageCategoryKey=value=>{
 if(typeof value!=='string')return null;
 const k=value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 return k.length>=1&&k.length<=32&&/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(k)&&k!=='all'?k:null;
};
export const imageCategoryLabel=k=>k==='all'?'All images':k.charAt(0).toUpperCase()+k.slice(1);
export const imageCategories=(...groups)=>[...new Set([...defaultImageCategories,...groups.flat().map(imageCategoryKey).filter(Boolean)])];

export const validLibraryPaint=p=>validCardPaint(p)&&['gradient','prism'].includes(p.mode)&&p.stops.length===(p.mode==='prism'?5:2);
