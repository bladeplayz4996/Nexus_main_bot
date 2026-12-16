import {whitelist,saveWhitelist} from '../../bot/features/guild_whitelist.js';
import {listBlocklist,editBlocklist} from '../../bot/features/blocklist_library.js';
import {formPanelRoutes} from './form_panel_routes.js';
import personalRankRoutes from './personal_rank_routes.js';
import {statfsSync} from 'node:fs';
import {libraryCatalog,providerHosts,ownerDescriptions,deregisteredPath} from '../../bot/global_addons/owner_controls.js';
import {namedDrafts,saveNamedDraft,loadNamedDraft} from '../../bot/features/owner_drafts.js';
import {buildSourceBackup,publishedSnapshot} from '../../bot/features/owner_backup.js';
import {databaseStorage} from '../../bot/global_addons/db.js';
import {recordHttpRequest,recordRuntimeEvent} from '../../bot/global_addons/runtime_monitor.js';
import {validateStudio,applyDescriptions} from '../../bot/features/owner_studio.js';
import {changedDescriptionPaths,changedMapKeys} from '../../bot/global_addons/owner_description_patch.js';
import {validatePresence} from '../../bot/features/presence.js';
import {protectedCommand} from '../../bot/global_addons/command_paths.js';
import {hybridSupported,hybridAliases} from '../../bot/global_addons/hybrid_commands.js';
import {contextCommands} from '../../bot/features/context_commands.js';
import {runtimeSnapshot} from '../../bot/global_addons/runtime_monitor.js';
import {defaultOnboarding,readOnboarding,saveOnboarding,readOnboardingHistory,validateOnboarding,onboardingVariables,onboardingLinks} from '../../bot/features/inviter_onboarding.js';
import {managementState,publishManagement,managementHistory,saveDraft,readDraft,configurableFields,variableCatalog,validateManagement,executeWorkflow} from '../../bot/features/owner_management.js';
import {activeLogEvents} from '../../shared/log_catalog.js';
import {studioHistory} from '../../bot/features/owner_studio.js';
import {commandPaths,commandArgumentPaths} from '../../bot/global_addons/command_paths.js';
import {logExample} from '../../bot/features/log_preview_data.js';
import {logPayload,logVariables} from '../../bot/features/log_rules.js';
import {assertBotOwner,studioCatalog,studioState,saveStudio,fetchApplicationEmojiCatalog,studioVariables} from '../../bot/features/owner_studio.js';
import {manifestCommands} from '../../bot/command_registry.js';
import { dashboardCommandManifest } from '../../bot/global_addons/command_paths.js';
import { publicConfig } from './public_config.js';
import {createDatabaseProbe,publicStatusSnapshot} from './public_status.js';
import { isOwner, getPresence, setPresence, presenceTick, presenceState } from '../../bot/features/presence.js';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { auth, session, requireAuth, csrf } from './auth_routes.js';
import { guildRoutes } from './guild_routes.js';
import { registry, navigation } from '../../bot/global_addons/config_registry.js';
import { collections } from '../../bot/global_addons/collections.js';
import { variables } from '../../bot/global_addons/variable_parser.js';
import { q } from '../../bot/global_addons/db.js';
import { AppError, logError } from '../../bot/global_addons/error_logger.js';

async function verifyNewEmojis(client,previous,next){
  const ids=v=>new Set([...JSON.stringify(v??{}).matchAll(/<a?:[a-zA-Z0-9_]+:(\d{17,22})>/g)].map(m=>m[1]).concat(Object.values(v?.emojiAliases??{}).filter(id=>typeof id==='string'&&/^\d{17,22}$/.test(id))));
  const old=ids(previous),added=[...ids(next)].filter(id=>!old.has(id));
  if(!added.length)return;
  if(!client.isReady())throw new AppError('Connect Discord to validate new application emojis',503);
  const available=new Set((await fetchApplicationEmojiCatalog(client)).map(e=>e.id));
  if(added.some(id=>!available.has(id)))throw new AppError('New global custom emojis must exist in the Nexus application emoji library. Existing unavailable emojis are preserved.');
}

export function proxyHops(value = process.env.TRUST_PROXY_HOPS ?? '0') {
  if (!/^[0-5]$/.test(value)) {
    throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 5');
  }
  return Number(value);
}

// Configure middleware first, then API routes and the dashboard static files.
export function createServer(client) {
  const app = express();
  const hops = proxyHops();
  app.set('trust proxy', hops || false);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { imgSrc: ["'self'", 'https:', 'data:'], connectSrc:["'self'",'https://api.giphy.com'], upgradeInsecureRequests: null }
      },
      crossOriginEmbedderPolicy: false
    })
  );
  // Public hashed bundles/fonts are not authenticated and must not consume the
  // API quota or trigger a TiDB session lookup for every asset.
  const dist = resolve('dist');
  if(existsSync(dist))app.use(express.static(dist,{index:false,setHeaders:(res,path)=>{
    if(/[/\\]assets[/\\]/.test(path)&&/-[A-Za-z0-9_-]{6,}\.(?:js|css|webp|png|woff2?)$/.test(path))res.setHeader('Cache-Control','public, max-age=31536000, immutable');
    else res.setHeader('Cache-Control','public, max-age=3600');
  }}));
  app.use((req,res,next)=>{if(/^\/(api|auth)(?:\/|$)/.test(req.path))res.on('finish',()=>recordHttpRequest(res.statusCode));next();});
  app.use(express.json({ limit: '4mb' }));
  // With zero trusted hops, deliberately identify the socket peer; forwarded
  // headers are ignored, not trusted. An explicitly configured hop count still
  // receives the library's standard validation.
  app.use(['/api','/auth'],rateLimit({windowMs:60000,limit:180,standardHeaders:true,legacyHeaders:false,handler:(_req,res)=>res.status(429).json({error:'Dashboard request limit reached. Wait a moment and retry.'}),...(!hops?{validate:{xForwardedForHeader:false}}:{})}));
  app.get(['/health', '/api/health'], (req, res) =>
    res.json({ status: 'running', bot: client.isReady(), commands: !!client.nexusRegistered })
  );
  const publicDatabaseStatus=createDatabaseProbe(()=>q('health.ping'));
  app.get('/api/v1/status',async(req,res)=>{res.set('Cache-Control','no-store');res.json(publicStatusSnapshot(client,await publicDatabaseStatus()));});
  app.get('/ready', async (req, res) => {
    await q('health.ping');
    const bot=client.isReady(),commands=!!client.nexusRegistered;
    res.status(bot&&commands ? 200 : 503).json({ database: true, bot, commands });
  });
  app.use((req,res,next)=>(req.path==='/api/v1/catalog'||!/^\/(api|auth)(?:\/|$)/.test(req.path))?next():session(req,res,next));
  app.use(['/auth', '/api/auth'], auth);
  app.get('/api/v1/me', (req, res) =>
    res.json({
      user: req.session
        ? {
            id: req.session.user_data.id,
            username: req.session.user_data.username,
            avatar: req.session.user_data.avatar
          }
        : null,
      csrf: req.session?.csrf ?? null,
      configured: !!process.env.DISCORD_CLIENT_ID,
      online: client.isReady(),
      owner: isOwner(req.session?.user_data.id)
    })
  );
  app.get('/api/v1/catalog', (req, res) =>
    res.set('Cache-Control','no-cache, no-store, must-revalidate').json({
      ...(req.query.scope==='public'?{}:{registry: Object.fromEntries(Object.entries(registry).filter(([key]) => key !== 'command_triggers')),collections: Object.fromEntries(Object.entries(collections).filter(([key]) => key !== 'command_triggers')),variables}),
      navigation,
      website: publicConfig(),
      featureDescriptions:Object.fromEntries(Object.values(registry).filter(x=>x.title&&x.description).map(x=>[x.title,x.description])),
      commands: [...client.nexusCommands.values()].map(dashboardCommandManifest),
      commandSurface:{registered:!!client.nexusRegistered,contexts:contextCommands.map(c=>({name:c.name,type:c.type})),prefixPaths:commandPaths([...client.nexusCommands.values()]).filter(c=>!c.options?.some(o=>[1,2].includes(o.type))&&hybridSupported(c.name)).map(c=>c.name),aliases:hybridAliases}
    })
  );
  app.get('/api/v1/presence', requireAuth, async (req, res) => {
    if (!isOwner(req.session.user_data.id)) {
      throw new AppError('Bot owner required', 403);
    }
    res.json({...await getPresence(),dispatch:presenceState(),ready:client.isReady()});
  });
  app.put('/api/v1/presence', requireAuth, csrf, async (req, res) => {
    const saved=await setPresence(req.session.user_data.id, req.body.value, req.body.revision);
    let dispatch;
    try{dispatch=await presenceTick(client,{force:true});}catch(e){logError('presence.apply',e);dispatch={sent:false,reason:'Gateway update failed; automatic retry will continue.'};}
    res.json({...saved,dispatch,ready:client.isReady()});
  });
  app.get('/api/v1/owner-studio',requireAuth,async(req,res)=>{
    assertBotOwner(req.session.user_data.id);res.set('Cache-Control','private, no-store');
    const catalog=studioCatalog(manifestCommands);
    for(const entry of catalog.entries.filter(e=>e.key.startsWith('log:'))){const event=entry.key.slice(4),sample=logExample(event);const original=logPayload(event,'Example server event',sample.channel,sample.user,sample.details,true);entry.sample=studioVariables(original,logVariables(event,'Example server event',sample.channel,sample.user,sample.details,true));entry.default={layout:'classic',content:'',embeds:[{title:'{response.title}',description:'{response.text}',color:original.embeds[0].color}]};}
    res.json({...studioState(),catalog,guilds:[...client.guilds.cache.values()].map(g=>({id:g.id,name:g.name})),registered:!!client.nexusRegistered});
  });
  app.get('/api/v1/owner-studio/emojis',requireAuth,async(req,res)=>{
    assertBotOwner(req.session.user_data.id);res.set('Cache-Control','private, no-store');
    if(!client.isReady())throw new AppError('Discord gateway unavailable',503);
    res.json({items:await fetchApplicationEmojiCatalog(client)});
  });
  app.put('/api/v1/owner-studio',requireAuth,csrf,async(req,res)=>{
    assertBotOwner(req.session.user_data.id);
    const previous=studioState(), previousCommands=applyDescriptions(manifestCommands);
    await verifyNewEmojis(client,previous.value,req.body.value);
    if(Object.keys(req.body.value?.modules??{}).some(k=>Object.hasOwn(managementState().value.workflows,k)))throw new AppError('A workflow already uses that module name');
    const saved=await saveStudio(req.session.user_data.id,req.body.value,req.body.revision,studioCatalog(manifestCommands));
    const changed=JSON.stringify(previous.value.descriptions)!==JSON.stringify(saved.value.descriptions);
    let descriptionSync;
    if(changed){client.nexusRefreshDescriptions?.();const edited=new Set(changedMapKeys(previous.value.descriptions,saved.value.descriptions));const paths=changedDescriptionPaths(previousCommands,applyDescriptions(manifestCommands)).filter(p=>edited.has(p));descriptionSync={updated:[],unchanged:[],missing:[],failed:paths,manual:true};}
    res.json({...saved,descriptionSync,registrationPending:!!(descriptionSync?.missing?.length||descriptionSync?.failed?.length)});
  });
  const owner=(req,res,next)=>{assertBotOwner(req.session.user_data.id);res.set('Cache-Control','private, no-store');next();};
  app.get('/api/v1/owner-whitelist',requireAuth,owner,async(req,res)=>res.json(await whitelist.state(client)));
  app.put('/api/v1/owner-whitelist',requireAuth,owner,csrf,async(req,res)=>res.json(await saveWhitelist(client,req.body,req.session.user_data.id)));
  app.get('/api/v1/owner-runtime',requireAuth,owner,async(req,res)=>res.json({...runtimeSnapshot(client,(()=>{try{const s=statfsSync(process.cwd());return {totalBytes:s.blocks*s.bsize,freeBytes:s.bavail*s.bsize}}catch{return null}})()),databaseBytes:await databaseStorage()}));
  app.get('/api/v1/owner-onboarding',requireAuth,owner,async(req,res)=>res.json({...await readOnboarding(),variables:onboardingVariables,defaults:defaultOnboarding(),linksConfigured:!!onboardingLinks('123456789012345678')}));
  app.put('/api/v1/owner-onboarding',requireAuth,owner,csrf,async(req,res)=>{await verifyNewEmojis(client,(await readOnboarding()).value,req.body.value);res.json(await saveOnboarding(req.session.user_data.id,req.body.value,req.body.revision));});
  app.post('/api/v1/owner-onboarding/validate',requireAuth,owner,csrf,(req,res)=>{const rows=[];try{validateOnboarding(req.body.value);rows.push({label:'Message and variables',ok:true,message:'Valid'},{label:'Onboarding links and buttons',ok:true,message:'Valid'});}catch(e){rows.push({label:'Onboarding configuration',ok:false,message:e.message});}res.json({valid:rows.every(r=>r.ok),rows});});
  app.get('/api/v1/owner-onboarding/history',requireAuth,owner,async(req,res)=>res.json({items:await readOnboardingHistory(req.session.user_data.id)}));
  app.get('/api/v1/owner-onboarding/history/:revision',requireAuth,owner,async(req,res)=>{const row=await readOnboardingHistory(req.session.user_data.id,Number(req.params.revision));if(!row)throw new AppError('Revision unavailable',404);res.json(row);});
  const argumentNames=()=>commandArgumentPaths(manifestCommands);
  const names=()=>[...commandPaths(manifestCommands).map(x=>x.name),...Object.keys(studioState().value.modules)];
  app.get('/api/v1/owner-management',requireAuth,owner,(req,res)=>res.json({...managementState(),fields:configurableFields(),modules:Object.fromEntries(Object.entries(registry).map(([k,v])=>[k,{title:v.title,section:v.section,canDisable:v.fields.enabled?.type==='boolean'}])),variables:[...variableCatalog(),...['content','title','description','fields','footer','image','thumbnail','author','text'].map(x=>({key:'response.'+x,category:'response',description:'Original response '+x}))],publicVariables:variables,logEvents:activeLogEvents,commands:commandPaths(manifestCommands).map(c=>({name:c.name,description:studioState().value.descriptions[c.name]??c.description,category:c.category,module:c.module,protected:protectedCommand(c.name),options:c.options})),guilds:[...client.guilds.cache.values()].map(g=>({id:g.id,name:g.name,memberCount:g.memberCount}))}));
  app.put('/api/v1/owner-management',requireAuth,owner,csrf,async(req,res)=>{
    const v=validateManagement(req.body.value,names(),argumentNames());
    await verifyNewEmojis(client,managementState().value,v);
    for(const r of Object.values(v.logDefaults))if(r.value.channel&&!client.guilds.cache.get(r.guilds[0])?.channels.cache.has(r.value.channel))throw new AppError('Log channel is not in the selected server');
    for(const w of Object.values(v.workflows))if(w.trigger!=='command'&&!w.guilds.every(id=>client.guilds.cache.get(id)?.channels.cache.get(w.channel)?.isTextBased()))throw new AppError('Workflow destination must exist in every selected server (select one for a channel ID)');
    const before=managementState().value,previousCommands=applyDescriptions(manifestCommands),saved=await publishManagement(req.session.user_data.id,v,req.body.revision,names(),argumentNames());
    const deregisteredChanged=JSON.stringify(before.deregistered)!==JSON.stringify(v.deregistered);
    const edited=new Set([...changedMapKeys(before.commandDescriptions,v.commandDescriptions),...changedMapKeys(before.commandArgumentDescriptions,v.commandArgumentDescriptions)]);
    const paths=changedDescriptionPaths(previousCommands,applyDescriptions(manifestCommands)).filter(p=>edited.has(p));
    if(deregisteredChanged||paths.length)client.nexusRefreshDescriptions?.();
    const descriptionSync=paths.length?{updated:[],unchanged:[],missing:[],failed:paths,manual:true}:undefined;
    const registrationPending=deregisteredChanged||!!(descriptionSync?.missing?.length||descriptionSync?.failed?.length);
    recordRuntimeEvent('owner.management','PUBLISHED');res.json({...saved,descriptionSync,registrationPending});
  });
  app.post('/api/v1/owner-command-description/retry',requireAuth,owner,csrf,async(req,res)=>{
    const paths=req.body?.paths, allowed=new Set(studioCatalog(manifestCommands).descriptions.map(x=>x.key));
    if(!Array.isArray(paths)||!paths.length||paths.length>26||paths.some(path=>typeof path!=='string'||!allowed.has(path)||path.split('.')[0]!==paths[0].split('.')[0]))throw new AppError('Invalid command description paths');
    res.json({updated:[],unchanged:[],missing:[],failed:paths,manual:true});
  });
  app.post('/api/v1/owner-management/test',requireAuth,owner,csrf,async(req,res)=>{
    const {name,workflow,input}=req.body;const v=validateManagement({workflows:{[name]:workflow}},names());const w=v.workflows[name];const payloads=[];
    const g={id:w.guilds[0]??'123456789012345678',name:'Sample server'};
    const ran=await executeWorkflow(name,{...w,enabled:true,roles:[],channels:[],permission:'none'},{guild:g,user:{id:req.session.user_data.id,username:req.session.user_data.username},arg:String(input??'').slice(0,2000)},p=>payloads.push(p),{dry:true});
    res.json({ran,payloads,simulation:true,skipped:w.actions.filter(a=>['reward','timeout','role_add','role_remove'].includes(a.type)).map(a=>a.type)});
  });
  const checks=(value,validate)=>{const rows=[];for(const [group,content] of Object.entries(value??{})){try{validate({...(group==='disabledVariables'?{aliases:value.aliases??{}}:{}),[group]:content});rows.push({label:group,ok:true,message:'Valid'});}catch(e){rows.push({label:group,ok:false,message:e.message});}}try{validate(value);rows.push({label:'Complete configuration',ok:true,message:'Valid'});}catch(e){rows.push({label:'Complete configuration',ok:false,message:e.message});}return {valid:rows.every(r=>r.ok),rows};};
  app.post('/api/v1/owner-management/validate',requireAuth,owner,csrf,(req,res)=>res.json(checks(req.body.value,v=>validateManagement(v,names(),argumentNames()))));
  app.post('/api/v1/owner-studio/validate',requireAuth,owner,csrf,(req,res)=>{const empty={templates:{},descriptions:{},modules:{},emojiAliases:{},targeting:{}};res.json(checks(req.body.value,v=>validateStudio({...empty,...v},studioCatalog(manifestCommands))));});
  app.post('/api/v1/presence/validate',requireAuth,owner,csrf,(req,res)=>{const rows=[];try{validatePresence(req.body.value);for(const label of ['Status and activity','Rotating messages','Rotation interval'])rows.push({label,ok:true,message:'Valid'});}catch(e){rows.push({label:'Presence settings',ok:false,message:e.message});}res.json({valid:rows.every(r=>r.ok),rows});});
  app.get('/api/v1/owner-blocklists',requireAuth,owner,async(req,res)=>res.json(await listBlocklist(req.query,{owner:true})));
  app.put('/api/v1/owner-blocklists',requireAuth,owner,csrf,async(req,res)=>res.json(await editBlocklist(req.session.user_data.id,req.body)));
  app.get('/api/v1/owner-library',requireAuth,owner,(req,res)=>res.json({banks:libraryCatalog(),providers:providerHosts}));
  app.get('/api/v1/owner-backup',requireAuth,owner,async(req,res)=>{const snapshot=await publishedSnapshot();res.json({changes:Object.entries(snapshot).filter(([k])=>['management','studio','onboarding','presence','blocklists'].includes(k)).map(([section,value])=>({section,groups:Object.entries(value).map(([name,v])=>({name,entries:v&&typeof v==='object'?Object.keys(v).length:1,keys:v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).slice(0,300):[]}))})),scope:'Published owner configuration and complete source; no credentials or member data'});});
  app.get('/api/v1/owner-backup/download',requireAuth,owner,async(req,res)=>{const bytes=await buildSourceBackup();res.type('application/zip').attachment('Nexus_Owner_Source_Backup.zip').send(bytes);});
  app.get('/api/v1/owner-drafts/:kind',requireAuth,owner,async(req,res)=>res.json({items:await namedDrafts(req.session.user_data.id,req.params.kind)}));
  app.post('/api/v1/owner-drafts/:kind',requireAuth,owner,csrf,async(req,res)=>res.json(await saveNamedDraft(req.session.user_data.id,req.params.kind,req.body.name,req.body.value)));
  app.get('/api/v1/owner-drafts/:kind/:id',requireAuth,owner,async(req,res)=>res.json({value:await loadNamedDraft(req.session.user_data.id,req.params.kind,req.params.id)}));

  for(const kind of ['studio','management']){
    app.get('/api/v1/owner-'+kind+'/draft',requireAuth,owner,async(req,res)=>res.json({value:await readDraft(req.session.user_data.id,kind)}));
    app.put('/api/v1/owner-'+kind+'/draft',requireAuth,owner,csrf,async(req,res)=>{await saveDraft(req.session.user_data.id,kind,req.body.value);res.json({saved:true});});
    const history=kind==='studio'?studioHistory:managementHistory;
    app.get('/api/v1/owner-'+kind+'/history',requireAuth,owner,async(req,res)=>res.json({items:await history(req.session.user_data.id)}));
    app.get('/api/v1/owner-'+kind+'/history/:revision',requireAuth,owner,async(req,res)=>{const row=await history(req.session.user_data.id,Number(req.params.revision));if(!row)throw new AppError('Revision unavailable',404);res.json({value:row.value,revision:row.revision,updatedAt:row.updatedAt});});
  }
  app.use('/api/v1/player-rank',requireAuth,csrf,personalRankRoutes(client));
  app.use('/api/v1/forms',requireAuth,csrf,formPanelRoutes(client));
  app.use('/api/v1/guilds', requireAuth, csrf, guildRoutes(client));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route' }));
  if (existsSync(dist)) {
    // Missing old hashed chunks must fail as assets, never return HTML as JS.
    app.get(/^\/assets\//, (req,res)=>res.status(404).type('text').send('Asset not found; reload the dashboard.'));
    app.get(/.*/, (req, res) => {res.set('Cache-Control','no-cache, no-store, must-revalidate');res.sendFile(resolve(dist, 'index.html'));});
  } else {
    app.get('/', (req, res) => res.status(503).send('Run npm run build before npm start.'));
  }
  app.use((e, req, res, next) => {
    // A refused live-member lookup is an expected consequence of an offline
    // gateway, not a separate unidentified server failure.
    if(e instanceof AppError && e.status===503 && e.message==='Discord gateway unavailable'){
      console.warn(JSON.stringify({time:new Date().toISOString(),scope:'http',code:'GATEWAY_UNAVAILABLE',status:503}));
    }else if(!(e instanceof AppError && e.status>=400 && e.status<500))logError('http', e);
    // Expected authentication/permission/validation responses are not runtime failures.
    res
      .status(e.status ?? 500)
      .json({ error: e instanceof AppError ? e.message : 'Request failed; inspect server logs' });
  });
  return app;
}
