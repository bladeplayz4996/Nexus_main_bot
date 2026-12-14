import React,{useMemo,useState} from 'react';
import {visibleNavigation} from './navigation_v11.js';
import {displayLabel} from './dashboard_labels.js';
import {Card,PageHeader} from '../design/primitives.jsx';
import {NavIcon} from '../design/icons.jsx';

const guidance={
 General:'Manage server profile, channels, roles, members and core settings.',
 Messaging:'Set up member communication, announcements, automation and support.',
 Command:'Configure the existing Nexus command surface and custom responses.',
 'Server Engagement':'Create an active community with levels, voice, rankings and games.',
 Roles:'Manage automatic, temporary, persistent and interactive role assignment.',
 Moderation:'Manage member conduct, invitations, warnings, moderation cases and event logs.',
 Security:'Protect the server against suspicious joins, raids and destructive activity, and manage recovery controls.',
 Economy:'Configure currency, rewards, shops and member transactions.',
 'Social Feeds':'Manage supported external content notifications.',
 Utilities:'Explore helpful tools, lookups and audit controls.'
};
const moduleGuidance={
 Announcement:'Personalize join, leave, ban, boost and role reward announcements, with message previews and delivery options.',
 'Slash Command':'Manage availability and restrictions for the original slash commands and context menus.',
 Settings:'Configure command defaults and dashboard access permissions.',
 'Custom Profile':'Customize supported server-specific bot profile fields and restore Discord defaults.',
 Misc:'Configure utility commands, external lookups, polls, suggestions and subscriptions.',
 Main:'View server status, Discord permissions, operational health and quick actions.',
 'Image Library':'Upload and manage reusable message and card artwork.',
 Members:'Browse the current member directory and search for users.',
 Channels:'Inspect server channels and Nexus access to those channels.',
 'Message Builder':'Build and preview standard Discord embeds and Components V2 messages.',
 Template:'Store reusable message configurations for supported modules.',
 Levels:'Configure text and voice experience, level announcements, rank cards and reward roles.',
 Leaderboard:'View the current server XP leaderboard.',
 Colours:'Find and configure the existing colour command controls.',
 'Role Directory':'Inspect roles, hierarchy and whether Nexus can assign each role.',
 'Auto Nick':'Set nickname formatting for newly joined members.',
 'Invite Tracker':'Track invitation sources, joins and departures using observed Discord invite activity.',
 'Auto Mod':'Configure automated content filters, heat detection and custom moderation rules.',
 Honeypot:'Configure trap channels and responses to prohibited activity.',
 Verification:'Manage member verification requirements and verified roles.',
 'Raid Protection':'Detect unusual join waves and configure automatic responses.',
 'Anti-Nuke':'Detect destructive administrative activity and manage quarantine.',
 Lockdown:'Configure emergency channel locks and raid-triggered restrictions.',
 'Join Gate':'Screen new members using account age, avatar and configured responses.',
 Backup:'Manage server backups and authorized restoration.',
 'Security General':'Live security score, admission roles and owner-issued permits.',
 Moderation:'Manage moderation settings, safeguards, cases and ban operations.',
 Warnings:'Configure warning rules, presets and thresholds, and issue or review warnings.',
 'Moderation Cases':'Review recorded cases, evidence and supported case actions.',
 Transaction:'Inspect member balances and transaction records; authorize adjustments.',
 'Artist Release':'Manage artist release notification subscriptions.',
 Reddit:'Manage subreddit notification subscriptions.',
 Logs:'Configure event logging channels by category or individual Discord event.',
 'Audit Logs':'Inspect dashboard audit records and configure authorized retention and cleanup.'
};
export default function FeaturesDirectory({catalog,onCommands}){
 const [query,setQuery]=useState(''),[category,setCategory]=useState('');
 const groups=useMemo(()=>Object.entries(visibleNavigation(catalog?.navigation)),[catalog?.navigation]);
 const term=query.trim().toLowerCase(),descriptions=catalog?.featureDescriptions??{};
 const found=groups.filter(([name])=>!category||name===category).map(([name,entries])=>[name,entries.filter(e=>[name,e.label,moduleGuidance[e.label]??'',...e.pages,...e.pages.map(p=>descriptions[p]??'')].join(' ').toLowerCase().includes(term))]).filter(([,entries])=>entries.length);
 const total=groups.reduce((n,[,entries])=>n+entries.length,0);
 return <>
  <PageHeader title="Features" subtitle="Discover the real modules available in Nexus. Configure them within an authorized server workspace." action={catalog?.website?.featuresUrl&&<a className="button secondary" href={catalog.website.featuresUrl} target="_blank" rel="noopener noreferrer">Read full feature documentation ↗</a>}/>
  <div className="nx-catalog-summary"><div className="metric"><strong>{groups.length}</strong><small>Categories</small></div><div className="metric"><strong>{total}</strong><small>Module workspaces</small></div><button type="button" className="secondary" onClick={onCommands}>Browse commands →</button></div>
  <Card padding="compact"><label className="field">Find a feature<input placeholder="Search modules, e.g. Logging" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="row nx-filter-chips" aria-label="Feature categories">{['',...groups.map(([name])=>name)].map(name=><button key={name} className={'secondary '+(category===name?'active':'')} aria-pressed={category===name} onClick={()=>setCategory(name)}>{name||'All'}</button>)}</div></Card>
  {found.map(([name,entries])=><section className="nx-feature-group" key={name}><div className="nx-section-header"><div><h2>{name}</h2><p>{guidance[name]}</p></div><span className="badge">{entries.length}</span></div><div className="nx-feature-grid">{entries.map(e=><Card padding="compact" key={e.label}><div className="nx-feature-title"><span className="nx-feature-icon"><NavIcon name={e.label}/></span><h3>{e.label}</h3></div><p>{moduleGuidance[e.label]??e.pages.map(p=>descriptions[p]).find(Boolean)??('Configure '+e.label.toLowerCase()+' using the existing dashboard settings.')}</p>{e.pages.length>1&&<ul>{e.pages.map(p=><li key={p}>{displayLabel(p)}</li>)}</ul>}</Card>)}</div></section>)}
  {!found.length&&<p className="empty">No features match your search.</p>}
 </>;
}
