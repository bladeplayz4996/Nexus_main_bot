import NxSelect from '../shared/nx_select.jsx';
import React from 'react';
import {version as packageVersion} from '../../../package.json';

export function NavigationIdentity({className=''}) {
 return <div className={'nx-sidebar-identity '+className}><img src="/nexus-logo.webp" alt="" width="34" height="34"/><strong className="nav-caption">Nexus</strong></div>;
}
export function DrawerClose({onClose,label='Close navigation'}) {
 return <button type="button" className="secondary nx-drawer-close nx-full-drawer-close" data-drawer-close aria-label={label} title={label} onClick={onClose}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h12M3 12h9M3 18h12M21 8l-4 4 4 4"/></svg></button>;
}
export function NavigationVersion({version}) {
 return <footer className="nx-navigation-version nav-caption" aria-label="Nexus version">{version??('V'+packageVersion)}</footer>;
}
export function GuildPicker({guild,guilds=[],onGuild}) {
 if(!guild)return null;
 return <div className="design-guild-select">{guild.icon?<img className="design-guild-icon" src={guild.icon} alt=""/>:<span className="design-guild-initial" aria-hidden="true">{guild.name?.slice(0,2).toUpperCase()}</span>}<NxSelect aria-label="Active server" className="server-select" value={guild.id} onChange={e=>onGuild(e.target.value)}>{guilds.filter(g=>g.manageable).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</NxSelect></div>;
}


export function NavigationRefresh({onRefresh,refreshing,label='Refresh current page'}) {
 return <button type="button" className="secondary nx-sidebar-icon nx-navigation-refresh" aria-label={label} title={label} disabled={refreshing} onClick={onRefresh}><svg className={refreshing?'nx-refreshing':''} width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg></button>;
}
