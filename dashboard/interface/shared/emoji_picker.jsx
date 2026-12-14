import AnchoredPopover from './anchored_popover.jsx';
import {parseRichText} from './rich_text_tokens.js';
import unicodeEmoji from './unicode_emojis.json';
import {skinTones,applySkinTone} from './emoji_tones.js';
import React,{createContext,useContext,useState,useRef} from 'react';
const EmojiContext=createContext({items:[],label:'Custom emojis',icon:''});
export const useEmojiCatalog=()=>useContext(EmojiContext);
export function EmojiProvider({items=[],label='Server emojis',icon='',children}){return <EmojiContext.Provider value={{items,label,icon}}>{children}</EmojiContext.Provider>}
const groups={
 'Smileys & people':'😀 😃 😄 😁 😆 😅 😂 🤣 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤔 🤫 🤭 😎 🥳 😏 😒 😔 😢 😭 😤 😡 🤯 😱 🥺 🫡 🫠 😴 🤡 💀 👻 🤖 👋 🤚 ✋ 👌 ✌️ 🤞 🤟 🤘 👍 👎 👏 🙌 🫶 🙏 💪 👀',
 'Animals & nature':'🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦉 🦋 🐝 🐢 🐠 🐬 🐙 🐉 🌱 🌿 🍀 🌷 🌸 🌹 🌻 🌈 ☀️ 🌙 ⭐ ⚡ 🔥 💧',
 'Food & drink':'🍏 🍎 🍌 🍓 🍒 🍇 🍉 🍑 🍍 🥑 🍕 🍔 🍟 🌮 🍜 🍣 🍦 🍰 🎂 🍪 🍫 🍿 ☕ 🧋 🥤',
 'Activities & objects':'🎮 🕹️ 🎲 🎯 🏆 🥇 🎉 🎊 🎁 🎈 🎵 🎤 🎧 🎨 📷 📚 📝 💻 📱 💡 🔑 🔒 🛡️ 🔧 ⚙️ 📌 📎 🗑️ 💰 🪙 💎 🚀 ✈️ 🌍',
 'Symbols':'❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 💕 💖 ✨ 💯 ✅ ❌ ❗ ❓ ⚠️ ℹ️ ➕ ➖ ➡️ ⬅️ ⬆️ ⬇️ 🔔 🔇 🔗 ♻️ 🟢 🔴 🟡 🔵 🟣 ⚪ ⚫'
};
const names={'😀':'grinning smile','😂':'laugh tears','🥰':'love hearts','❤️':'red heart','👍':'thumbs up','👋':'wave hello','🔥':'fire','✅':'check success','❌':'cross error','🎉':'party celebration','🐱':'cat','🐶':'dog','💀':'skull','💖':'sparkling heart','✨':'sparkles','⚠️':'warning','🚀':'rocket','🎮':'game controller','🥺':'pleading cute','😭':'cry','😎':'cool sunglasses','💎':'diamond','🪙':'coin','🛡️':'shield'};
for(const [group,rows] of Object.entries(unicodeEmoji)){const existing=groups[group]?.split(' ')??[];groups[group]=[...new Set([...existing,...rows.map(r=>r[0])])].join(' ');for(const [glyph,name] of rows)names[glyph]=[names[glyph],name].filter(Boolean).join(' ');}
export const emojiToken=e=>'<'+(e.animated?'a':'')+':'+e.name+':'+e.id+'>';
export function EmojiText({value,resources}){
 return <span className="nx-color-text">{parseRichText(value,resources).map((part,i)=>part.kind==='emoji'?<img key={i} className="nx-inline-emoji" src={part.url} alt={part.label} onError={e=>{e.currentTarget.title='Unavailable emoji '+part.label;e.currentTarget.classList.add('missing-emoji');}}/>:part.kind==='text'?<React.Fragment key={i}>{part.text}</React.Fragment>:<span key={i} className="nx-mention">{part.label}</span>)}</span>;
}
export default function EmojiPicker({onPick,disabled=false,trigger=null}){
 const {items,label,icon:serverIcon}=useEmojiCatalog(),[open,setOpen]=useState(false),[search,setSearch]=useState(''),[expanded,setExpanded]=useState({}),[toneMenu,setToneMenu]=useState(false);
 const wrap=useRef(null),[hover,setHover]=useState('');
 const read=k=>{try{const v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]}catch{return []}};
 const [recent,setRecent]=useState(()=>read('nx-recent-emoji')),[favorites,setFavorites]=useState(()=>read('nx-favorite-emoji'));
 const [tone,setTone]=useState(()=>{try{const t=localStorage.getItem('nx-emoji-tone');return skinTones.includes(t)?t:''}catch{return ''}});
 const store=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
 const close=()=>{setOpen(false);setToneMenu(false);setSearch('');setHover('')};
 const permitted=t=>!t.startsWith('<')||items.some(e=>emojiToken(e)===t);
 const pick=t=>{const next=[t,...recent.filter(x=>x!==t)].slice(0,40);setRecent(next);store('nx-recent-emoji',JSON.stringify(next));onPick(t);close()};
 const favorite=(e,t)=>{e.preventDefault();const next=favorites.includes(t)?favorites.filter(x=>x!==t):[...favorites,t];setFavorites(next);store('nx-favorite-emoji',JSON.stringify(next))};
 const q=search.toLowerCase().trim(),matches=(t,n)=>!q||t.toLowerCase().includes(q)||n.toLowerCase().includes(q);
 const categories=open?[['recent','◷','Frequently used',recent.filter(permitted).map(t=>[t,names[t]??t])],['server','◆',label,items.map(e=>[emojiToken(e),e.name])],['favorites','★','Favorites',favorites.filter(permitted).map(t=>[t,names[t]??t])],...['Smileys & people','Animals & nature','Food & drink','Activities','Travel & places','Objects','Symbols','Flags'].map((k,i)=>[k,['☺','🌿','🍎','⚽','✈','💡','♥','⚑'][i],k,[...new Map((groups[k]??'').split(' ').filter(Boolean).map(t=>[applySkinTone(t,tone),names[t]??t])).entries()]])]:[];
 return <span className="nx-emoji-picker" ref={wrap}>
 <button type="button" className="nx-emoji-toggle" aria-label="Browse emojis" title="Browse emojis" aria-expanded={open} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={e=>{e.preventDefault();e.stopPropagation();open?close():setOpen(true)}}>{trigger??"☺"}</button>
 {open&&<AnchoredPopover anchor={wrap} className="nx-emoji-popover nx-emoji-categories" role="dialog" ariaLabel="Emoji browser" onDismiss={close} width={420} maxHeight={460} align="end">
 <div className="nx-emoji-toolbar"><div className="nx-emoji-search"><span aria-hidden="true">⌕</span><input placeholder="Search emojis" aria-label="Search emojis" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button className="secondary" type="button" onClick={()=>setSearch('')} aria-label="Clear emoji search">×</button>}</div><div className="nx-tone-wrap"><button type="button" className="secondary nx-tone-toggle" aria-label="Default skin tone" aria-expanded={toneMenu} onClick={()=>setToneMenu(!toneMenu)}>{'👏'+tone}</button>{toneMenu&&<div className="nx-tone-menu" role="group" aria-label="Choose skin tone">{skinTones.map((t,i)=><button type="button" key={t} aria-label={['Default','Light','Medium light','Medium','Medium dark','Dark'][i]} aria-pressed={tone===t} onClick={()=>{setTone(t);store('nx-emoji-tone',t);setToneMenu(false)}}>{'👏'+t}</button>)}</div>}</div><button type="button" className="secondary nx-emoji-close" aria-label="Close emoji browser" onClick={close}>×</button></div>
 <div className="nx-emoji-scroll" onMouseLeave={()=>setHover('')}>{categories.map(([k,icon,title,entries])=>{const list=entries.filter(([t,n])=>matches(t,n));const visible=!!q||!!expanded[k];if(q&&!list.length)return null;return <section className="nx-emoji-group" key={k}><button type="button" className="secondary nx-emoji-category" aria-expanded={visible} onClick={()=>{setSearch('');setExpanded(old=>({...old,[k]:!old[k]}))}}><span aria-hidden="true">{k==='server'&&serverIcon?<img className="nx-emoji-server-icon" src={serverIcon} alt=""/>:icon}</span><b>{title}</b><small>{entries.length}</small><span aria-hidden="true">{visible?'⌄':'›'}</span></button>{visible&&<div className="nx-emoji-grid">{list.map(([t,n])=><button type="button" key={t} title={n} aria-label={n} onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setHover(t)} onFocus={()=>setHover(t)} onClick={()=>pick(t)} onContextMenu={e=>favorite(e,t)}><EmojiText value={t}/></button>)}{!list.length&&<small className="muted">No emojis yet.</small>}</div>}</section>})}{q&&!categories.some(c=>c[3].some(([t,n])=>matches(t,n)))&&<p className="muted">No matching emojis.</p>}</div>
 <div className="nx-emoji-footer"><span className="nx-emoji-preview"><EmojiText value={hover||'☺'}/></span><span>{hover?(names[hover]??(hover.startsWith('<')?hover.split(':')[1]:hover)):'Select an emoji'}<small> Server and Unicode emojis · right-click to favorite</small></span>{hover&&<button type="button" className="secondary" aria-label="Toggle favorite" onClick={e=>favorite(e,hover)}>{favorites.includes(hover)?'★':'☆'}</button>}</div>
 </AnchoredPopover>}</span>;
}
