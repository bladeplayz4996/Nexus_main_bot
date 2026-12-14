import React from 'react';
import {NavIcon} from '../design/icons.jsx';
import {NavigationIdentity,DrawerClose,NavigationVersion,NavigationRefresh} from './navigation_header.jsx';

export default function GlobalSidebar({page,onPage,open,drawer,collapsed,onClose,user,owner,onSettings,onLogout,version,onRefresh,refreshing,refreshNotice}){
 const links=['Home','Servers','Commands','Features','Status','Help'];
 return <aside id="workspace-navigation" className={'sidebar nx-global-sidebar '+(open?'open':'')} role={drawer?'dialog':undefined} aria-modal={drawer&&open?true:undefined} aria-label="Global navigation">
  <div className="nx-nav-header nx-global-nav-header">
   <NavigationIdentity/>
   <div className="nx-nav-header-actions"><NavigationRefresh onRefresh={onRefresh} refreshing={refreshing}/><DrawerClose onClose={onClose}/></div>
  </div>
  {refreshNotice&&<small className="nx-sidebar-refresh-notice" role="status">{refreshNotice}</small>}
  <nav className="nx-nav-scroll" aria-label="Public pages">
   <section><div className="nx-section-label nav-caption">Explore</div>{links.map(label=><button key={label} type="button" aria-current={label===page?'page':undefined} aria-label={label} title={label} className={'navitem '+(label===page?'selected':'')} onClick={()=>onPage(label)}><NavIcon name={label}/><span className="nav-caption">{label}</span></button>)}</section>
   {owner&&<section><div className="nx-section-label nav-caption">Management</div><a href="/owner" className="navitem" title="Owner Dashboard"><NavIcon name="Setting"/><span className="nav-caption">Owner Dashboard</span></a></section>}
  </nav>
  {!user&&<div className="nx-profile-footer"><a href={'/auth/login?return='+encodeURIComponent(location.pathname)} className="button nx-sign-in"><NavIcon name="Members"/><span className="nav-caption">Sign in</span></a></div>}
  <NavigationVersion version={version}/>
 </aside>;
}
