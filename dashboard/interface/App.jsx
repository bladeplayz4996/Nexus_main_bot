import {SubsectionCards} from './shared/section_navigation.jsx';
import LoveCalcPage from './shared/lovecalc_ui.jsx';
import SocialFeedPage from './shared/social_feed_ui.jsx';
import PersistentRolesPage from './shared/persistent_role_ui.jsx';
import TemporaryRolesPage from './shared/temporary_role_ui.jsx';
import {SocialGifsPage,ColoursPage,MinigamesPage} from './shared/social_game_ui.jsx';
import {PageRefreshContext,usePageRefresh} from './shared/page_refresh.jsx';
import WorkspaceErrorBoundary from './layout/workspace_error_boundary.jsx';
import {useDrawer} from './layout/use_drawer.js';
const UpcomingWeek=React.lazy(()=>import('./shared/week_ui.jsx'));
const BansPage=React.lazy(()=>import('./shared/bans_ui.jsx'));
const GuildDirectory=React.lazy(()=>import('./shared/guild_directory_ui.jsx'));
import Appearance from './design/appearance.jsx';
import {useAppearance} from './design/preferences.js';
import GlobalSidebar from './layout/global_sidebar.jsx';
import FeaturesDirectory from './shared/features_directory_ui.jsx';
const OwnerDashboard = React.lazy(() => import('./shared/owner_management_ui.jsx'));
import NotificationsPage,{useOwnerInbox,OwnerWorkflowSettings} from './shared/owner_inbox_ui.jsx';
import {Lucide} from './design/lucide_subset.jsx';
import {ActivityList,FoldCard} from './shared/audit_activity_ui.jsx';
import {EmojiProvider} from './shared/emoji_picker.jsx';
import {warnUnsaved} from './shared/save_feedback.jsx';
import { useDirtySources } from './shared/dirty_sources.js';
import UtilityDirectory from './shared/utility_directory_ui.jsx';
import { visiblePageFamilies } from './shared/design_layout.js';
const AuditPage=React.lazy(()=>import('./shared/audit_cleanup_ui.jsx'));
const LoggingPage=React.lazy(()=>import('./shared/logging_ui.jsx'));
const ShopPage=React.lazy(()=>import('./shared/economy_ui.jsx').then(m=>({default:m.ShopPage})));
const BalanceAdjustment=React.lazy(()=>import('./shared/economy_ui.jsx').then(m=>({default:m.BalanceAdjustment})));
import { displayLabel } from './shared/dashboard_labels.js';
const DashboardAccessPage=React.lazy(()=>import('./shared/dashboard_access_ui.jsx'));
import { allowedNavigation, canAccessPage } from '../../shared/dashboard_access.js';
import { SiteLinks } from './shared/site_links.jsx';
import ServerDirectory from './shared/server_directory_ui.jsx';
const ProfilePage=React.lazy(()=>import('./shared/profile_ui.jsx'));
const ModerationPage=React.lazy(()=>import('./shared/moderation_settings_ui.jsx').then(m=>({default:m.ModerationSettings})));
const HoneypotPage=React.lazy(()=>import('./shared/moderation_settings_ui.jsx').then(m=>({default:m.HoneypotPage})));
const ReasonPresets=React.lazy(()=>import('./shared/moderation_settings_ui.jsx').then(m=>({default:m.ReasonPresets})));
const ModerationCases=React.lazy(()=>import('./shared/moderation_settings_ui.jsx').then(m=>({default:m.ModerationCases})));
const AutoModWorkspace=React.lazy(()=>import('./shared/automod_next_ui.jsx').then(m=>({default:m.AutoModWorkspace})));
const AutoNickWorkspace=React.lazy(()=>import('./shared/automod_next_ui.jsx').then(m=>({default:m.AutoNickWorkspace})));
const ProtectionPage=React.lazy(()=>import('./shared/protection_ui.jsx').then(m=>({default:m.ProtectionPage})));
const InviteTrackerPage=React.lazy(()=>import('./shared/protection_ui.jsx').then(m=>({default:m.InviteTrackerPage})));
import { restoredWorkspace } from './shared/workspace_route.js';
const TicketQueue=React.lazy(()=>import('./shared/ticket_queue_ui.jsx'));
const RolePanelsPage=React.lazy(()=>import('./shared/role_panels_ui.jsx'));
const WarningPage=React.lazy(()=>import('./shared/protection_ui.jsx').then(m=>({default:m.WarningsWorkspace})));
const EngagementPanels=React.lazy(()=>import('./shared/engagement_panels_ui.jsx'));
const BirthdaysPage=React.lazy(()=>import('./shared/engagement_panels_ui.jsx').then(m=>({default:m.BirthdaysPage})));
const CommunityPanels=React.lazy(()=>import('./shared/community_panels_ui.jsx'));
const TicketPanelsPage=React.lazy(()=>import('./shared/ticket_panels_page.jsx'));
const MessagingPanelsPage=React.lazy(()=>import('./shared/messaging_panels_page.jsx'));
const AdvancedMessagePage=React.lazy(()=>import('./shared/message_builder_page.jsx'));
const LeaderboardPage=React.lazy(()=>import('./shared/analytics_ui.jsx').then(m=>({default:m.LeaderboardPage})));
const AnalyticsPage=React.lazy(()=>import('./shared/analytics_ui.jsx').then(m=>({default:m.AnalyticsPage})));
const WelcomePage=React.lazy(()=>import('./shared/module_pages.jsx').then(m=>({default:m.WelcomePage})));
const LevelingPage=React.lazy(()=>import('./shared/module_pages.jsx').then(m=>({default:m.LevelingPage})));
const MemberMessagePage=React.lazy(()=>import('./shared/module_pages.jsx').then(m=>({default:m.MemberMessagePage})));
import { LibraryProvider, ImageLibrary } from './shared/library_context.jsx';
const CaseMaterial=React.lazy(()=>import('./shared/case_material_ui.jsx'));
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Topbar from './layout/topbar_ui.jsx';
import Landing from './shared/public_landing.jsx';
import StatusPage from './shared/public_status_ui.jsx';
import Sidebar from './layout/sidebar_nav_ui.jsx';
const ConfigPage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.ConfigPage})));
const CollectionPage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.CollectionPage})));
const TablePage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.TablePage})));
const CommandPage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.CommandPage})));
const BackupPage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.BackupPage})));
const QuarantinePage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.QuarantinePage})));
const ReviewPage=React.lazy(()=>import('./shared/workspace.jsx').then(m=>({default:m.ReviewPage})));
import DataTable from './shared/data_table_ui.jsx';

function CombinedEditors({setDirty, children}) {
  const {forSource} = useDirtySources(setDirty);
  return children(forSource);
}

// Map dashboard navigation labels to stored collection identifiers.
const collectionFor = {
  Logs: 'log_rules',
  Subscriptions: 'feed_subscriptions',
  Honeypot: 'honeypots',
  'Artist Release':'feed_subscriptions', Reddit:'feed_subscriptions',
  Actions: 'action_rules',
  'Statistics Channels': 'static_counters',
  'Level Reward Rules': 'level_rewards',
  'Custom Protection Rules': 'guard_rules',
  Ticketing: 'ticket_panels',
  'Reaction Roles': 'role_panels',
  Forms: 'forms',
  Factions: 'factions',
  Templates: 'templates',
  'Shop & Role Picker Builder': 'shop',
  'Server Calendar': 'schedules'
};

// Shared same-origin API request helper.
const pendingReads=new Map();
function request(path,options={},csrf){
  const method=options.method??'GET';
  const key=method==='GET'?path+'|'+(csrf??''):null;
  if(key&&pendingReads.has(key))return pendingReads.get(key);
  const controller=new AbortController();
  // Bound a stalled proxy read; mutations are not blindly retried.
  const timer=setTimeout(()=>controller.abort(),45000);
  const run=(async()=>{
    try{
      const r=await fetch(path,{credentials:'same-origin',method,signal:controller.signal,
      headers:{'Content-Type':'application/json',...(csrf?{'X-CSRF-Token':csrf}:{})},
      ...(options.body?{body:JSON.stringify(options.body)}:{})});
      const data=await r.json().catch(()=>{const reason=r.status===429?'Dashboard request limit reached. Wait and retry.':r.status===401||r.status===403||r.redirected?'Session or access expired. Sign in again.':r.status>=500?'Hosting gateway returned HTTP '+r.status+'. Check FadeHost service connectivity and retry.':'Dashboard received an unexpected response (HTTP '+r.status+'). Refresh this section or sign in again.';throw Object.assign(Error(reason),{status:r.status});});
      if(!r.ok)throw Object.assign(Error(data.error??'HTTP '+r.status),{status:r.status});
      if(/^\/api\/v1\/guilds\/[^/]+\//.test(path) && options.feedback!==false && (['PUT','PATCH'].includes(method)||method==='POST'&&/\/(collections\/[^/]+|images)$/.test(path))) {
        window.dispatchEvent(new CustomEvent('nexus-save-feedback',{detail:data.operationId?'Saved. Applying changes…':'Changes saved'}));
      }
      return data;
    }catch(error){if(error.name==='AbortError')throw Error('Request timed out. Try refreshing this section.');throw error;}
    finally{clearTimeout(timer);if(key)pendingReads.delete(key);}
  })();
  if(key)pendingReads.set(key,run);
  return run;
}

function Overview({api,navigation,onPage,user,guild}){
 const [o,setO]=useState(null),[sync,setSync]=useState(null),[err,setErr]=useState('');
 const pending=useRef(false);
 const load=async()=>{if(pending.current)return;pending.current=true;try{const [a,b]=await Promise.all([api('/overview'),api('/sync/status')]);setO(a);setSync(b);setErr('')}catch(e){setErr(e.message)}finally{pending.current=false}};
 usePageRefresh(load);
 useEffect(()=>{load();const timer=setInterval(()=>{if(!document.hidden)void load()},30000);return()=>clearInterval(timer)},[api]);
 const modules=[
  ['Templates','Custom messages','message-square','Build reusable messages with embeds and interactive controls.','Create template'],
  ['Moderation Cases','Moderation cases','folder-open','Review recorded cases and moderation activity.','View cases'],
  ['Welcome','Member greetings','hand','Personalize join messages, direct welcomes and welcome cards.','Configure greetings'],
  ['Settings','Server settings','settings','Manage your server preferences and bot configuration.','Open settings'],
  ['Auto Mod','Automatic moderation','shield-alert','Configure automated content moderation and detection rules.','Configure filters'],
  ['Reaction Roles','Reaction roles','list-checks','Let members select roles through interactive panels.','Manage role panels'],
  ['Custom Profile','Bot profile','image','Customize how Nexus appears in this server.','Edit profile'],
  ['Logs','Logging','scroll-text','Select the events and channels for server logging.','Configure logs'],
  ['Moderation','Moderation tools','gavel','Manage moderation rules and member enforcement.','Open moderation']
 ];
 const allowed=new Set(Object.values(navigation??{}).flat());
 return <>
  <div className="pageheading nx-overview-welcome"><div><span className="eyebrow">SERVER CONTROL CENTER</span><h1>Welcome, <span>{user?.globalName??user?.username??'there'}</span>!</h1><p>Find frequently used tools for {o?.name??guild?.name??'your server'} below.</p></div></div>
  {err&&<p className="error">{err}</p>}
  <div className="metrics nx-overview-metrics">{[
   ['Members',o?.members,'users'],['Channels',o?.channels,'hash'],['Roles',o?.roles,'shield-check'],['Boosts',o?.boosts,'gem'],['Enabled modules',o?.enabled,'layers'],['Gateway ping',Number.isFinite(o?.ping)?o.ping+' ms':null,'activity']
  ].map(([label,value,icon])=><div className="metric" key={label}><Lucide name={icon}/><span>{label}</span><strong>{value??(o?'Unavailable':'—')}</strong></div>)}</div>
  <section className="nx-overview-modules"><h2>Frequently used modules</h2><div className="nx-overview-module-grid">{modules.filter(([key])=>allowed.has(key)).map(([key,title,icon,description,button])=><article className="panel nx-overview-module" key={key}><Lucide name={icon} size={21}/><h3>{title}</h3><p>{description}</p><button className="secondary" onClick={()=>onPage(key)}>{button} <Lucide name="arrow-up-right" size={15}/></button></article>)}</div></section>
  {guild?.access?.admin&&<OwnerWorkflowSettings api={api}/>}
  <FoldCard title="Bot permissions" icon="shield-check" subtitle="Effective permissions and gateway intents">{o?<><div className="chips">{o.permissions?.map(x=><span className="chip" key={x}>{x}</span>)}</div><p className="muted">Intents: {o.intents?.join(', ')||'Unavailable'}</p></>:<p className="muted">Permissions unavailable.</p>}</FoldCard>
  <FoldCard title="Scheduled deliveries & background tasks" icon="calendar-clock" subtitle="Schedule and delivery status"><DataTable items={sync?.jobs??[]}/></FoldCard>
  <FoldCard title="Recent changes" icon="history" subtitle="Latest configuration activity"><ActivityList items={sync?.changes?.length?sync.changes:sync?.operations??[]}/>{allowed.has('Audit Logs')&&<button className="secondary" onClick={()=>onPage('Audit Logs')}>View audit logs</button>}</FoldCard>
 </>;
}

export default function App() {
  const [me, setMe] = useState(null),
    [catalog, setCatalog] = useState(null),
    [guilds, setGuilds] = useState([]),
    [guild, setGuild] = useState(null),
    [page, setPage] = useState('Main'),
    [error, setError] = useState(''),
    [resources, setResources] = useState({}),
    [dirty, setDirty] = useState(false),
    [menu, setMenu] = useState(false),
    [drawer,setDrawer]=useState(()=>typeof window.matchMedia==='function'?window.matchMedia('(max-width: 767px)').matches:false),
    [loading, setLoading] = useState(true),
    [listing,setListing]=useState(false),
    [query, setQuery] = useState(''),
    [clientId, setClientId] = useState(null),
    [personal,setPersonal]=useState(false), [globalPage,setGlobalPage]=useState(()=>location.pathname==='/home'?'Home':location.pathname==='/commands'?'Commands':location.pathname==='/features'?'Features':location.pathname==='/status'?'Status':location.pathname==='/help'?'Help':'Servers');
  const [appearance,updateAppearance]=useAppearance();
  const [schemaError,setSchemaError]=useState('');
  const refreshRegistry=useRef(new Set()).current;
  const [refreshing,setRefreshing]=useState(false),[refreshNotice,setRefreshNotice]=useState('');
  const refreshLock=useRef(false),activeGuild=useRef(null);activeGuild.current=guild?.id;
  const closeDrawer=useCallback(()=>setMenu(false),[]);
  useEffect(()=>{if(location.pathname.replace(/\/$/,'')==='/guilds/compare')history.replaceState(null,'','/');},[]);
  useEffect(()=>{const media=window.matchMedia?.('(max-width: 767px)');const change=e=>{setDrawer(e.matches);setMenu(false);};media?.addEventListener?.('change',change);return()=>media?.removeEventListener?.('change',change);},[]);
  useDrawer(!loading&&menu,closeDrawer,'workspace-navigation','workspace-nav-toggle');
  useEffect(()=>{document.documentElement.scrollTop=0;document.body.scrollTop=0},[guild?.id,page,globalPage]);
  const theme=appearance.theme;
  const ownerRoute = location.pathname.replace(/\/$/,'')==='/owner';
  const restored = useRef(null);
  const directoryLoadedFor=useRef(null);
  const navigation = useMemo(() => allowedNavigation(catalog?.navigation, guild?.access), [catalog?.navigation, guild?.access]);
  const storageKey = me?.user?.id ? 'nexus-workspace:' + me.user.id : null;
  const remember = (selected, current) => {
    if (!storageKey) return;
    try {
      if (selected) sessionStorage.setItem(storageKey, JSON.stringify({ guildId: selected.id, page: current }));
      else sessionStorage.removeItem(storageKey);
    } catch {}
  };

  const boot = () =>
    Promise.all([request('/api/v1/me'), ownerRoute?Promise.resolve(null):request('/api/v1/catalog?scope=public')])
      .then(([m, c]) => {
        setMe(m);
        if(c)setCatalog(previous=>({...previous,...c}));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  useEffect(() => {
    boot();
  }, []);
  const directory = () => {setListing(true);return request('/api/v1/guilds')
      .then((x) => {
        setGuilds(x.items);
        directoryLoadedFor.current=me?.user?.id;
        if (storageKey && restored.current !== storageKey) {
          restored.current = storageKey;
          let saved;
          try { saved = JSON.parse(sessionStorage.getItem(storageKey)); } catch {}
          const linked=location.pathname.match(/^\/guilds\/(\d{17,22})\/?$/)?.[1];
          const linkedPage=new URLSearchParams(location.search).get('page');
          const route = globalPage==='Servers'?restoredWorkspace(linked?{guildId:linked,page:linkedPage??(saved?.guildId===linked?saved.page:'Main')}:saved, x.items, catalog?.navigation):null;
          if (route) { setGuild(route.guild); setPage(route.page); if(!linked)history.replaceState({nexusWorkspace:true},'','/guilds/'+route.guild.id+(route.page==='Main'?'':'?page='+encodeURIComponent(route.page))); }
          else if (saved) remember(null, 'Main');
        }
        setClientId(x.clientId);
        setMe((m) => ({ ...m, online: x.online }));
        setError('');
      })
      .catch((e) => setError(e.message)).finally(()=>setListing(false));};
  useEffect(() => {
    if (me?.user && !ownerRoute && globalPage==='Servers' && directoryLoadedFor.current!==me.user.id) {
      directory();
    }
  }, [me?.user?.id,globalPage]);
  const loadSchema=useCallback(()=>{setSchemaError('');return request('/api/v1/catalog').then(c=>{if(!c?.registry||!c?.collections)throw Error('Module catalog is incomplete. Retry workspace.');setCatalog(previous=>({...previous,...c}));}).catch(e=>setSchemaError(e.message));},[]);
  useEffect(()=>{if(guild&&!catalog?.registry)void loadSchema()},[guild?.id,!!catalog?.registry,loadSchema]);
  const api = useCallback(
    (path, opts) => request('/api/v1/guilds/' + guild?.id + path, opts, me?.csrf),
    [guild?.id, me?.csrf]
  );
  const inbox=useOwnerInbox(guild?api:null);
  useEffect(()=>{setRefreshNotice('');},[guild?.id,page,globalPage]);
  const refreshServer=async()=>{
    if(refreshLock.current||!guild)return;
    refreshLock.current=true;setRefreshing(true);setRefreshNotice('');
    const id=guild.id;
    try{
      const results=await Promise.allSettled([inbox.load(),api('/sync/refresh',{method:'POST'}).then(x=>{if(activeGuild.current===id)setResources(x)}),...Array.from(refreshRegistry,fn=>Promise.resolve().then(fn))]);
      if(activeGuild.current===id)setRefreshNotice(results.some(x=>x.status==='rejected')?'Some data could not be refreshed.':'Refresh requested.');
    }finally{refreshLock.current=false;setRefreshing(false);}
  };
  const refreshPublic=async()=>{
    if(refreshLock.current||guild)return;
    refreshLock.current=true;setRefreshing(true);setRefreshNotice('');
    try{
      await Promise.allSettled([globalPage==='Servers'&&me?.user?directory():boot(),...Array.from(refreshRegistry,fn=>Promise.resolve().then(fn))]);
      setRefreshNotice('Refresh requested.');
    }finally{refreshLock.current=false;setRefreshing(false);}
  };
  const ownerRequest=useCallback((path,opts)=>request(path,opts,me?.csrf),[me?.csrf]);
  const allow = () => { if(!dirty)return true; setMenu(false); requestAnimationFrame(()=>warnUnsaved()); return false; };
  const select = (id) => {
    if (!allow()) {
      return;
    }
    setGlobalPage('Servers');
    const selected = guilds.find(x => x.id === id && x.manageable);
    if (!selected) return;
    remember(selected, 'Main');
    history.pushState({nexusWorkspace:true},'','/guilds/'+id);
    setGuild(selected);
    setPage('Main');
    setDirty(false);
    setResources({});
    setMenu(false);
  };
  const home = () => {
    if (!me?.user) {setGlobalPage("Servers");setMenu(false);history.replaceState(null,'','/');return;}
    if (allow()) {
      setMenu(false);
      remember(null, 'Main');
      history.pushState(null,'','/');
      setGuild(null);
      setPage('Main');
      setGlobalPage('Servers');
      setDirty(false);
      directory();
    }
  };
  const goGlobal=(p)=>{if(!allow())return;setGlobalPage(p);setMenu(false);history.pushState(null,'',p==='Servers'?'/':'/'+p.toLowerCase());};
  const nav = (p,options={}) => {
    if (p===page) {
      setMenu(false);
      if(options.root&&[...new URLSearchParams(location.search).keys()].some(k=>k!=='page')&&allow()){history.pushState({nexusWorkspace:true,guildId:guild.id},'','/guilds/'+guild.id+(p==='Main'?'':'?page='+encodeURIComponent(p)));window.dispatchEvent(new PopStateEvent('popstate'));}
      return;
    }
    if (!canAccessPage(guild?.access, p)) return;
    if (allow()) {
      remember(guild, p);
      history.pushState({nexusWorkspace:true,from:page,guildId:guild.id},'','/guilds/'+guild.id+(p==='Main'?'':'?page='+encodeURIComponent(p)));
      setPage(p);
      setDirty(false);
      setMenu(false);
    }
  };
  useEffect(()=>{
    const onPop=()=>{
      const match=location.pathname.match(/^\/guilds\/(\d{17,22})\/?$/);
      if(!match){const publicPage={'/':'Servers','/home':'Home','/commands':'Commands','/features':'Features','/status':'Status','/help':'Help'}[location.pathname];if(publicPage){if(!allow()&&guild){history.pushState({nexusWorkspace:true},'','/guilds/'+guild.id+(page==='Main'?'':'?page='+encodeURIComponent(page)));return;}remember(null,'Main');setGuild(null);setPage('Main');setGlobalPage(publicPage);setResources({});setDirty(false);setMenu(false);}else location.reload();return;}
      const selected=guilds.find(x=>x.id===match[1]&&x.manageable);
      if(!selected){location.reload();return;}
      const requested=new URLSearchParams(location.search).get('page')||'Main';
      const next=canAccessPage(selected.access,requested)&&Object.values(catalog?.navigation??{}).flat().includes(requested)?requested:'Main';
      if(dirty&&(selected.id!==guild?.id||next!==page)&&!allow()){
        history.pushState({nexusWorkspace:true},'','/guilds/'+guild.id+(page==='Main'?'':'?page='+encodeURIComponent(page)));return;
      }
      if(selected.id!==guild?.id){setResources({});setGuild(selected);}
      if(next!==page||selected.id!==guild?.id){setPage(next);setDirty(false);remember(selected,next);}
      setMenu(false);
    };
    window.addEventListener('popstate',onPop);return()=>window.removeEventListener('popstate',onPop);
  },[guilds,guild?.id,page,dirty,catalog?.navigation]);
  useEffect(() => {
    if (!guild) {
      return;
    }
    let active = true, busy=false;
    const load = (initial=false) => {if(busy||(!initial&&document.hidden))return;busy=true;return api('/resources')
        .then((x) => {
          if (active) {
            setResources(x);
          }
        })
        .catch((e) => {
          if (active) {
            setError(e.message);
          }
        }).finally(()=>{busy=false;});};
    load(true);
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [guild?.id]);
  useEffect(() => {
    if (!guild) return;
    let active = true, busy=false;
    const refresh = () => {if(busy||document.hidden)return;busy=true;return api('/access').then(access => {
      if (!active) return;
      setGuild(previous => {
        if (!previous || previous.id !== guild.id) return previous;
        return JSON.stringify(previous.access) === JSON.stringify(access) ? previous : { ...previous, access };
      });
    }).catch(e => {
      if (!active || e.status !== 403) return;
      setError('Your dashboard access was revoked. Use the sidebar refresh to continue.');
      setGuild(null);
      setPage('Main');
      setResources({});
      setDirty(false);
      directory();
    }).finally(()=>{busy=false;});};
    const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [guild?.id, api]);
  useEffect(() => {
    if (guild && !canAccessPage(guild.access, page)) {
      setPage('Main');
      setDirty(false);
      remember(guild, 'Main');
    }
  }, [guild?.access, page]);

  useEffect(() => {
    const fn = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [dirty]);
  const logout = () => {
    if (allow()) {
      remember(null, 'Main');
      request('/auth/logout', { method: 'POST' }, me.csrf)
        .then(() => location.reload())
        .catch((e) => setError(e.message));
    }
  };
  const family=visiblePageFamilies(navigation).find(f=>f.pages.includes(page));
  const entry = Object.entries(catalog?.registry ?? {}).find(([, s]) => s.title === page);
  const collection = collectionFor[page];
  const props = { api, resources: {...resources, searchMembers: query => api('/resources/members?q='+encodeURIComponent(query))}, access: guild?.access, variables: catalog?.variables ?? [], setDirty };
  let workspace;
  if (!guild || !catalog?.registry) {
    workspace = <section className="panel nx-loading" role="status">{schemaError?<><p>{schemaError}</p><button onClick={loadSchema}>Retry workspace</button></>:'Loading module settings…'}</section>;
  } else if (!canAccessPage(guild.access, page)) {
    workspace = <p className="notice">This module is not available with your dashboard access.</p>;
  } else if (['Members','Channels','Role Directory'].includes(page)) {
    workspace=<GuildDirectory kind={page} api={api} resources={resources}/>;
  } else if (page==='Settings') {
    workspace=<ConfigPage {...props} moduleKey="settings" spec={catalog.registry.settings} singleCard/>;
  } else if(page==='Dashboard Access'){
    workspace=<DashboardAccessPage api={api} setDirty={setDirty}/>;
  } else if (['Backups & Restore','New Backup'].includes(page)) {
    workspace = <BackupPage key={page} api={api} createPage={page==='New Backup'} onCreate={()=>nav('New Backup')} onBack={()=>{if(history.state?.from==='Backups & Restore'&&history.state?.guildId===guild.id)history.back();else nav('Backups & Restore')}}/>;
  } else if (page === 'Custom Profile') {
    workspace = <ProfilePage {...props} spec={catalog.registry.profile} onOpenLibrary={canAccessPage(guild.access,'Image Library') ? ()=>nav('Image Library') : undefined} />;
  } else if (page === 'Moderation') {
    workspace = <ModerationPage catalog={catalog} guildId={guild.id} {...props} onNavigate={nav}/>;
  } else if(page==='Auto Mod'){
    workspace=<AutoModWorkspace {...props}/>;
  } else if(page==='Auto Nicks'){
    workspace=<AutoNickWorkspace {...props}/>;
  } else if(page==='Honeypot'){
    workspace=<HoneypotPage {...props}/>;
  } else if(page==='Reason Presets'){
    workspace=<ReasonPresets {...props}/>;
  } else if (['Security General','Verification','Raid Protection','Anti-Nuke','Lockdown','Join Gate'].includes(page)) {
    workspace = <ProtectionPage key={page} page={page} catalog={catalog} {...props} />;
  } else if (page === 'Invite Tracker') {
    workspace = <InviteTrackerPage catalog={catalog} {...props} />;
  } else if (page === 'Warnings') {
    workspace = <WarningPage catalog={catalog} {...props} />;
  } else if (page === 'Giveaways') {
    workspace = <CommunityPanels key='giveaways' kind='giveaway_panels' guildId={guild.id} {...props}/>;
  } else if (page === 'Forms') {
    workspace = <CommunityPanels key='forms' kind='forms' guildId={guild.id} {...props}/>;
  } else if (page === 'Server Calendar') {
    workspace = <CommunityPanels key='calendar' kind='calendar_panels' guildId={guild.id} {...props}/>;
  } else if (['Welcome','Leave','Ban announcements','Boost announcements','Role Reward Announcement'].includes(page)) {
    workspace = <WelcomePage catalog={catalog} {...props} />;
  } else if (page==='Server Tag Rewards') {
    workspace=<MemberMessagePage moduleKey="server_tag" title="Server tag rewards" catalog={catalog} {...props}/>;
  } else if (page === 'Master Settings & Currency' || page === 'Earning & Streaks') {
    const moduleKey=page==='Master Settings & Currency'?'economy':'earning';
    workspace=<ConfigPage key={moduleKey} {...props} moduleKey={moduleKey} spec={catalog.registry[moduleKey]} fieldKeys={moduleKey==='earning'?Object.keys(catalog.registry.earning.fields).filter(k=>k!=='streakBoxes'&&!/^(daily|weekly|monthly)(Cooldown|Min|Max)$/.test(k)):null}/>;
  } else if (page === 'Leveling') {
    workspace = <LevelingPage catalog={catalog} {...props} />;
  } else if (page === 'Image Library') {
    workspace = <ImageLibrary api={api} setDirty={setDirty} />;
  } else if (page === 'Reaction Roles') {
    workspace = <RolePanelsPage {...props} />;
  } else if (['Temporary Voice','Statistics Channels','Starboard'].includes(page)) {
    const kind=({'Temporary Voice':'temporary_voice_panels','Statistics Channels':'static_counters','Starboard':'starboard_panels'})[page];
    const key=({'Temporary Voice':'temporary_voice','Statistics Channels':'statistics_channels','Starboard':'starboard'})[page];
    workspace=<CombinedEditors setDirty={setDirty}>{forSource=><EngagementPanels kind={kind} {...props} key={kind} setDirty={forSource('panels')} legacyEditor={<ConfigPage {...props} moduleKey={key} spec={catalog.registry[key]} embedded setDirty={forSource('legacy')}/>}/>}</CombinedEditors>;
  } else if (page === 'Birthdays') {
    workspace=<BirthdaysPage {...props}/>;
  } else if (page === 'Stats') {
    workspace = <AnalyticsPage catalog={catalog} {...props} />;
  } else if (page === 'Notifications') {
    workspace=<NotificationsPage inbox={inbox}/>;
  } else if (page === 'Main') {
    workspace = <Overview api={api} navigation={navigation} onPage={nav} user={me?.user} guild={guild}/>;
  } else if (page==='Ticketing') {
    workspace=<TicketPanelsPage key={guild.id} {...props}/>;
  } else if (['Actions','Auto Responders','Auto Threads','Sticky Messages'].includes(page)) {
    workspace = <MessagingPanelsPage key={page} page={page} catalog={catalog} {...props}/>;
  } else if (page === 'Message Builder') {
    workspace = <AdvancedMessagePage catalog={catalog} {...props} />;
  } else if (page === 'Templates') {
    workspace = <AdvancedMessagePage key="templates" templates catalog={catalog} {...props} />;
  } else if (['YouTube','Twitch','Reddit','Artist Release'].includes(page)) {
    workspace=<SocialFeedPage key={page} platform={({'YouTube':'youtube','Twitch':'twitch','Reddit':'reddit','Artist Release':'artist'})[page]} {...props}/>;
  } else if (page === 'LoveCalc') {
    workspace=<LoveCalcPage {...props}/>;
  } else if (page === 'Colours') {
    workspace = <ColoursPage {...props}/>;
  } else if(page==='Social & Puzzles'){
    workspace=<CombinedEditors setDirty={setDirty}>{forSource=><><div className="pageheading"><div><h1>Social</h1><p>Manage interaction GIFs and community preferences.</p></div></div><SocialGifsPage {...props} setDirty={forSource('gifs')}/><ConfigPage {...props} moduleKey="social" spec={catalog.registry.social} embedded setDirty={forSource('social')}/></>}</CombinedEditors>;
  } else if(page==='Mini-Games'){
    workspace=<MinigamesPage {...props}/>;
  } else if(page==='Persistent Roles'){
    workspace=<PersistentRolesPage {...props}/>;
  } else if (page === 'Temporary Roles') {
    workspace = <CombinedEditors setDirty={setDirty}>{forSource=><><TemporaryRolesPage {...props} setDirty={forSource("timers")}/><details className="panel"><summary>Manual temporary role command settings</summary><ConfigPage {...props} moduleKey="temporary_roles" spec={catalog.registry.temporary_roles} embedded setDirty={forSource("legacy")}/></details></>}</CombinedEditors>;
  } else if (page === 'Auto Roles') {
    workspace = <ConfigPage moduleKey="role_trigger_auto" spec={catalog.registry.role_trigger_auto} {...props} resources={{...props.resources}}/>;
  } else if (page === 'Slash Commands') {
    workspace = <CommandPage {...props} />;
  } else if (page === 'Server Leaderboard') {
    workspace = <LeaderboardPage catalog={catalog} {...props}/>;
  } else if (page === 'Audit Logs') {
    workspace = <AuditPage api={api} guild={guild} access={guild.access}/>;
  } else if (page === 'Moderation Cases') {
    workspace=<ModerationCases {...props} guildId={guild.id}/>;
  } else if (page === 'Shop & Role Picker Builder') {
    workspace = <ShopPage catalog={catalog} {...props} />;
  } else if (page === 'Member Economy & Logs') {
    workspace = (
      <>
        <BalanceAdjustment {...props} />
        <TablePage api={api} path="/economy/accounts" title="Member economy" />
        <TablePage api={api} path="/economy/ledger" title="Transaction ledger" />
        <TablePage api={api} path="/economy/purchases" title="Refundable role purchases" />
      </>
    );
  } else if (page === 'Misc') {
    workspace = <UtilityDirectory surface={catalog.commandSurface} commands={catalog.commands??[]} canManage={canAccessPage(guild.access,'Slash Commands')} onManage={()=>nav('Slash Commands')}/>;
  } else if (page === 'Logs') {
    workspace = <LoggingPage catalog={catalog} {...props}/>;
  } else if (entry || collection) {
    workspace = (
      <CombinedEditors setDirty={setDirty}>{forSource => <>
        {entry && (
          <ConfigPage
            moduleKey={entry[0]}
            spec={entry[1]}
            fieldKeys={entry[0] === 'earning' ? Object.keys(entry[1].fields).filter(k => k !== 'streakBoxes' && !/^(daily|weekly|monthly)Cooldown$/.test(k)) : null}
            preview={['Leave', 'Ban announcements', 'Boost announcements', 'Server Tag Rewards'].includes(page)}
            {...props} setDirty={forSource('configuration')}
          />
        )}
        {page==='Server Calendar'&&<UpcomingWeek api={api} resources={resources} onPage={nav}/>}
        {page === 'Statistics Channels' && (
          <TablePage api={api} path="/counters" title="Counter runtime status" />
        )}
        {page === 'Subscriptions' && (
          <TablePage api={api} path="/feed-status" title="Subscription delivery status" />
        )}
        {page === 'Logs' && (
          <TablePage api={api} path="/log-status" title="Event rule delivery status" />
        )}
        {page === 'Logs' && (
          <><TablePage api={api} path="/event-logs" title="Retained Discord event metadata" />{guild.access?.admin&&!guild.access?.owner&&<AuditPage api={api} guild={guild} access={guild.access} cleanupOnly/>}</>
        )}
        {page === 'Ticketing' && (
          <TicketQueue api={api} />
        )}
        {page === 'Anti-Nuke & Quarantine' && <QuarantinePage api={api} />}
        {page === 'Permits, Rescue Key & Appeals' && <ReviewPage api={api} />}
        {page === 'Shop & Role Picker Builder' && (
          <div className="panel">
            <button onClick={() => nav('Reaction Roles')}>Open Reaction Roles panels</button>
          </div>
        )}
        {collection && (
          <CollectionPage key={page} kind={collection} schema={catalog.collections[collection]} {...props} fixedPlatform={page==='Reddit'?'reddit':page==='Artist Release'?'artist':undefined} setDirty={forSource('records')} />
        )}
      </>}</CombinedEditors>
    );
  } else {
    workspace = <section className="panel" role="alert"><h2>{page}</h2><p>This module has no registered workspace. Refresh or return to Main.</p><button className="secondary" onClick={()=>nav('Main')}>Return to Main</button></section>;
  }
  const openSettings=()=>{if(allow()){setPersonal(true);setMenu(false);}};
  if(personal)return <Appearance value={appearance} onChange={updateAppearance} user={me?.user} request={ownerRequest} initialGuild={guild?.id} onBack={()=>setPersonal(false)} onLogout={logout}/>;
  if(ownerRoute){if(loading)return <main className="landing">Connecting to Nexus…</main>;if(!me?.owner)return <main className="landing"><h1>Bot owner access required</h1><p>Server ownership does not grant this permission.</p><a className="button" href={me?.user?'/':'/auth/login?return=%2Fowner'}>{me?.user?'Return to servers':'Sign in with Discord'}</a></main>;return <React.Suspense fallback={<main className="landing">Loading Owner Studio…</main>}><OwnerDashboard request={ownerRequest} user={me.user} theme={theme} onSettings={openSettings} onLogout={logout} onHome={()=>location.assign('/')}/></React.Suspense>;}
  return (
    <>
      <Topbar
        guild={guild}
        guilds={guilds}
        onGuild={select}
        onHome={home}
        user={me?.user}
        onLogout={logout}
        onSettings={openSettings}
        onMenu={() => setMenu(true)} menuOpen={menu} drawer={drawer}
        online={me?.online}
        website={catalog?.website}
        theme={theme}
        onTheme={()=>{}} navigationReady={!loading}
      />
      {error && (
        <div className="globalerror">
          {error}{' '}
          <button
            className="secondary"
            onClick={() => {
              setError('');
              if(guild)api('/resources?refresh=1').then(setResources).catch(e=>setError(e.message));else if(me?.user)directory();else boot();
            }}
          >
            Retry
          </button>
        </div>
      )}
      {loading ? (
        <div className="landing">Connecting to Nexus…</div>
      ) : !guild ? (
        <div className="shell nx-public-shell" key="public-shell">
          {menu&&<div className="design-drawer-backdrop visible" aria-hidden="true" onClick={closeDrawer}/>}
          <GlobalSidebar page={globalPage} onPage={goGlobal} open={menu} collapsed={false} drawer={true} onClose={closeDrawer} user={me?.user} owner={me?.owner} onSettings={openSettings} onLogout={logout} version={catalog?.website?.version} onRefresh={refreshPublic} refreshing={refreshing} refreshNotice={refreshNotice}/>
          <main className="workspace nx-public-workspace" id="content" inert={menu?true:undefined}>
          <PageRefreshContext.Provider value={refreshRegistry}><React.Suspense fallback={<div className="panel nx-loading">Loading page…</div>}>
          {globalPage==='Commands'?<UtilityDirectory surface={catalog?.commandSurface} commands={catalog?.commands??[]} canManage={false}/>:globalPage==='Features'?<FeaturesDirectory catalog={catalog} onCommands={()=>goGlobal('Commands')}/>:globalPage==='Status'?<StatusPage request={request}/>:globalPage==='Help'?<section className="panel"><h1>Nexus help</h1><p>Choose an authorized server to configure its modules. Use the command catalog to find commands and their options.</p><button onClick={()=>goGlobal('Commands')}>Browse commands</button><SiteLinks website={catalog?.website}/></section>:globalPage==='Home'||!me?.user?<Landing me={me} catalog={catalog} returnPath={location.pathname} onManage={()=>goGlobal('Servers')}/>:<>
          <div className="pageheading">
            <div>
              <span className="eyebrow">YOUR SERVERS</span>
              <h1>Choose a workspace</h1>
              <p>Manage your authorized servers, or invite NEXUS where you have installation permission.</p>
            </div>
          </div>
          {me.owner && <section className="panel spread"><div><h2>Global Owner Dashboard</h2><p>Manage Nexus defaults, workflows, messages, emojis and server notices.</p></div><a className="button" href="/owner">Open Owner Dashboard</a></section>}
          <input
            placeholder="Find a server…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {listing&&!guilds.length?<div className="panel nx-loading" role="status">Loading authorized servers…</div>:<ServerDirectory guilds={guilds} query={query} clientId={clientId} website={catalog?.website} select={select} />}
          <SiteLinks website={catalog?.website} /></>}
          </React.Suspense></PageRefreshContext.Provider>
        </main></div>
      ) : (
        <div className="shell" key={"guild-shell:"+guild.id}>
          {menu&&<div className="design-drawer-backdrop visible" aria-hidden="true" onClick={closeDrawer}/>}<Sidebar key="server-sidebar" inbox={inbox} api={api} refreshing={refreshing} refreshNotice={refreshNotice} onSearchOpen={()=>setMenu(true)} navigation={navigation} page={page} onPage={nav} open={menu} collapsed={false} drawer={true} onClose={closeDrawer} mobile={drawer} user={me.user} onSettings={openSettings} onLogout={logout} onHome={home} guild={guild} guilds={guilds} onGuild={select} onRefresh={refreshServer} version={catalog?.website?.version} />
          <main className="workspace" data-page={page} key="server-workspace" inert={menu?true:undefined}>
            {family&&family.pages.length>1&&['Settings','Commands','Temporary Voice','Configuration','Misc'].includes(family.label)&&<SubsectionCards label={family.label+' subsections'} items={family.pages.map(p=>({id:p,title:displayLabel(p)}))} active={page} onChange={nav}/>}

            <PageRefreshContext.Provider value={refreshRegistry}>
            <EmojiProvider items={resources.emojis??[]} label={guild.name+' emojis'} icon={guild.icon??''}><LibraryProvider key={guild.id} api={api} guildId={guild.id} access={guild.access}>
              <div className="nx-page-content" key={page}>{(['Reason Presets','Moderation Cases'].includes(page)||page==='Slash Commands'&&history.state?.from==='Moderation')&&<button type="button" className="secondary" onClick={()=>{if(history.state?.from==='Moderation'&&history.state?.guildId===guild.id)history.back();else nav('Moderation')}}>← Moderation</button>}<WorkspaceErrorBoundary><React.Suspense fallback={<section className="panel nx-loading" role="status">Loading workspace…</section>}>{workspace}</React.Suspense></WorkspaceErrorBoundary></div>
            </LibraryProvider></EmojiProvider></PageRefreshContext.Provider>
          </main>
        </div>
      )}
    </>
  );
}
