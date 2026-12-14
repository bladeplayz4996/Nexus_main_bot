import {useEffect,useState} from 'react';
import {readHex,toHex} from './colour.js';
import {customAccent,customProperties} from './custom_accent.js';
import presets from './presets.json' with {type:'json'};
export {presets};
export const themes=['system','light','dark'],motions=['system','full','reduced'],accents=[...Object.keys(presets),'custom'];
const valid=(list,x,fallback)=>list.includes(x)?x:fallback;
export function readPreferences(storage){
 const get=k=>{try{return storage?.getItem(k)}catch{return null}};
 const colour=readHex(get('nexus:accent-colour')?.toLowerCase()??null);
 return {theme:valid(themes,get('nexus:theme')??get('nexus-theme'),'system'),accent:valid(accents,get('nexus:accent'),'blue')==='custom'&&!colour?'blue':valid(accents,get('nexus:accent'),'blue'),colour:colour?toHex(colour):'#378bff',motion:valid(motions,get('nexus:motion'),'system')};
}
export function applyPreferences(p,root,media){
 const colour=readHex(p.colour);
 const mode=p.theme==='system'?(media?.matches?'dark':'light'):p.theme;
 root.dataset.theme=mode;root.dataset.accent=p.accent==='custom'&&!colour?'blue':p.accent;root.dataset.motion=p.motion;
 if(colour)for(const [key,value] of Object.entries(customProperties(customAccent(colour))))root.style.setProperty(key,value);
 root.style.colorScheme=mode;
}
export function getStorage(){try{return window.localStorage}catch{return null}}
export function useAppearance(){
 const [p,setP]=useState(()=>readPreferences(getStorage()));
 useEffect(()=>{const media=window.matchMedia?.('(prefers-color-scheme: dark)');const apply=()=>applyPreferences(p,document.documentElement,media);apply();media?.addEventListener?.('change',apply);return()=>media?.removeEventListener?.('change',apply)},[p]);
 useEffect(()=>{const sync=e=>{if(!e.key||e.key.startsWith('nexus:')||e.key==='nexus-theme')setP(readPreferences(getStorage()))};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync)},[]);
 const update=patch=>setP(old=>{const next={...old,...patch};if(!themes.includes(next.theme)||!accents.includes(next.accent)||!motions.includes(next.motion)||!readHex(next.colour))return old;try{for(const [k,v] of Object.entries(next))getStorage()?.setItem('nexus:'+(k==='colour'?'accent-colour':k),v);getStorage()?.setItem('nexus-theme',next.theme)}catch{}return next});
 return [p,update];
}
