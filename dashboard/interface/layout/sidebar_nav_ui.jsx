import {visibleNavigation} from '../shared/navigation_v11.js';
import React,{useState,useEffect,useRef} from 'react';
import {NavIcon} from '../design/icons.jsx';
import {NavigationIdentity,DrawerClose,NavigationVersion,GuildPicker} from './navigation_header.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
export default function Sidebar({navigation,page,onPage,open,collapsed,drawer,onClose,onExpand,user,onSettings,onLogout,onHome,guild,guilds,onGuild,onRefresh,version,api,refreshing,refreshNotice,onSearchOpen,inbox}){
 const groups=visibleNavigation(navigation);
 const [query,setQuery]=useState(''),[closed,setClosed]=useState({});
 const searchRef=useRef(null),searchRequested=useRef(false);
 useEffect(()=>{if(open&&searchRequested.current){searchRequested.current=false;requestAnimationFrame(()=>searchRef.current?.focus());}},[open]);
 useEffect(()=>{const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(open)requestAnimationFrame(()=>searchRef.current?.focus());else{searchRequested.current=true;onSearchOpen?.();}}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[open,onSearchOpen]);
 useEffect(()=>{const active=Object.entries(groups).find(([,entries])=>entries.some(e=>e.pages.includes(page)))?.[0];if(active)setClosed(prev=>({...prev,[active]:false}));},[page]);
 const term=query.trim().toLowerCase();
 return <aside id="workspace-navigation" aria-label="Workspace navigation" role={drawer?'dialog':undefined} aria-modal={drawer&&open?true:undefined} className={'sidebar nx-server-sidebar '+(open?'open':'')}>
    <div className="nx-nav-header nx-server-drawer-header"><NavigationIdentity/><div className="nx-server-drawer-actions">
      <button type="button" className="secondary nx-sidebar-icon" aria-label="Refresh server dashboard" title="Refresh server dashboard" disabled={refreshing} onClick={onRefresh}><svg className={refreshing?'nx-refreshing':''} width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg></button>
      <button type="button" className="secondary nx-sidebar-icon nx-inbox-bell" aria-label={'Notifications'+(inbox?.unread?' ('+inbox.unread+' unread)':'')} title="Notifications" aria-current={page==='Notifications'?'page':undefined} onClick={()=>onPage('Notifications')}><Lucide name="mail" size={19}/>{inbox?.unread>0&&<span className="nx-bell-count" aria-hidden="true">{inbox.unread>99?'99+':inbox.unread}</span>}</button>
      <DrawerClose onClose={onClose}/>
    </div></div>
    <div className="nx-drawer-guild-controls"><GuildPicker guild={guild} guilds={guilds} onGuild={onGuild}/></div>
    {refreshNotice&&<small className="nx-sidebar-refresh-notice" role="status">{refreshNotice}</small>}
    <div className="nx-module-search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input ref={searchRef} aria-label="Search navigation" placeholder="Search modules…" value={query} onChange={e=>setQuery(e.target.value)}/><kbd>Ctrl+K</kbd></div>
    <nav className="nx-nav-scroll" aria-label="Server modules">{Object.entries(groups).map(([section,entries])=>{
      const visible=entries.filter(e=>[section,e.label,...e.pages].join(' ').toLowerCase().includes(term));
      return visible.length>0&&<section key={section}>
        <button type="button" className="navgroup" aria-expanded={!closed[section]||!!term||collapsed} onClick={()=>setClosed(prev=>({...prev,[section]:!prev[section]}))}><span className="nav-heading">{section}</span><span aria-hidden="true">{closed[section]&&!term?'›':'⌄'}</span></button>
        {(!closed[section]||term||collapsed)&&visible.map(({label,pages})=>{
          const matches=term?pages.filter(p=>p.toLowerCase().includes(term)):[];
          const links=matches.length&& !label.toLowerCase().includes(term)?matches.map(p=>({label:p,page:p})):[{label,page:pages[0]}];
          return links.map(link=><button type="button" key={label+':'+link.page} title={link.label} aria-label={link.label} className={'navitem '+(pages.includes(page)&&(!matches.length||link.page===page)?'selected':'')} aria-current={pages.includes(page)&&(!matches.length||link.page===page)?'page':undefined} onClick={()=>{onPage(link.page,{root:true});setQuery('')}}><NavIcon name={label}/><span className="nav-caption">{link.label}</span></button>);
        })}
      </section>;
    })}{!Object.entries(groups).some(([section,entries])=>entries.some(e=>[section,e.label,...e.pages].join(' ').toLowerCase().includes(term)))&&term&&<p className="muted">No matching modules.</p>}</nav>
    <NavigationVersion version={version}/>
  </aside>;
}
