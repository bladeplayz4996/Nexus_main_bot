import React from 'react';
import ProfileMenu from '../design/profile_menu.jsx';

export default function Topbar({ guild, guilds, onGuild, onHome, user, onLogout, onSettings, onMenu, menuOpen, drawer, online, website, theme, onTheme, navigationReady = false }) {
  return (
    <header className={'topbar'+(guild?' nx-server-topbar':'')} inert={menuOpen?true:undefined}>
      {(guild||navigationReady) && <button id="workspace-nav-toggle" type="button" className="secondary menu nx-menu-toggle" onClick={onMenu} aria-label="Expand sidebar" aria-controls="workspace-navigation" aria-expanded={!!menuOpen}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>}
      <button className="brand" aria-label="NEXUS home" onClick={onHome}>
        <img className="logo" src="/nexus-logo.webp" alt="" />
        <strong>Nexus</strong>
      </button>
      <div className="spacer" />
      <ProfileMenu user={user} onSettings={onSettings} onLogout={onLogout}/>
    </header>
  );
}
