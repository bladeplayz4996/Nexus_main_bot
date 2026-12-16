import {whitelist} from './features/guild_whitelist.js';
import {loveInteraction} from './features/lovecalc.js';
import {raidObserve,raidInteraction,raidTick} from './features/raid_response.js';
import {applyAutoNickname} from './features/auto_nickname.js';
import {nextAutoMod, nativeAutoModExecution} from './features/automod_next_runtime.js';
import {observePersistentRoles} from './features/persistent_role_panels.js';
import {detachExpiredPanelGrants} from './features/role_panels.js';
import {observeTemporaryRoles} from './features/temporary_role_panels.js';
import {birthdayTick,birthdayInteraction} from './features/birthdays.js';
import {starboardTick,engagementModuleEnabled,starboardMessageChanged} from './features/starboard_panels.js';
import {upgradedAutocomplete,upgradedComponent} from './commands/command_upgrade.js';
import "./features/card_font_config.js";
import {commandPolicies,commandPolicyDecision} from './features/command_policy.js';
import {calendarTick} from './features/calendar_panels.js';
import {dispatchBuilderCommand} from './features/builder_command_dispatch.js';
import {builderInteraction} from './global_addons/builder_actions.js';
import {restorePublishedBackup} from './features/owner_backup.js';
import {recordRuntimeEvent} from './global_addons/runtime_monitor.js';
import {availableCommandTree,deregisteredPath} from './global_addons/owner_controls.js';
import {securePrefixInteraction} from './features/secure_prefix.js';
import {retryStartup,monitorLease} from './global_addons/startup_recovery.js';
import {previousCommandPaths} from "./global_addons/command_path_migration.js";
import {checkGlobalBlacklist} from './features/owner_management.js';
import {recordCommandUsage} from './global_addons/runtime_monitor.js';
import {greetInviter} from './features/inviter_onboarding.js';
import {loadManagement,checkCommandPolicy,workflowChoices,workflowComponent,workflowEvent} from './features/owner_management.js';
import {roleValues} from './global_addons/owner_variables.js';
import {loadStudio,applyDescriptions,fetchApplicationEmojiCatalog,wrapStudioInteraction,availableModules,studioComponentKey} from './features/owner_studio.js';
import { activityCoins } from './features/activity_rewards.js';
import { sendCasualWelcome } from './features/casual_welcome.js';
import { startGateway } from './global_addons/gateway_startup.js';
import { ignoredCommand } from './global_addons/command_restrictions.js';
import { automaticRoast } from './commands/next_commands.js';
import { detachShopRoles } from './features/shop_roles.js';
import { syncServerTag, reconcileServerTags } from './features/server_tag.js';
import { prefixTrigger } from './features/command_triggers.js';
import { messageTrigger } from './features/message_triggers.js';
import { heatMessage } from './features/heat_system.js';
import { refreshInviteSnapshot, forgetInvites, inviteJoin, inviteLeave, inviteAudit, inviteChanged } from './features/invite_tracker.js';
import { setAdmissionEffects, screeningAdmission, enforceAdmissionHold, usernameAdmission, roleTrigger, isAdmitted, securityInteraction, admissionTick, admissionLeave } from './features/raid_verify_feature.js';
import { ticketControl } from './features/support_panels.js';
import { registerDiscordLogging } from './features/discord_log_events.js';
import {
  privateCommand,
  deferVisibility,
  sendInteractionError
} from './global_addons/interaction_visibility.js';
import { subscriptionTick } from './features/feed_subscriptions.js';
import { honeypotMessage, singleHoneypotMessage } from './features/honeypot_plus.js';
import { expireWarnings } from './features/moderation_plus.js';
import { queueActions } from './features/action_rules.js';
import { activity, sampleVoice } from './features/analytics.js';
import { counterTick } from './features/static_counters.js';
import { contextCommands, contextCommand } from './features/context_commands.js';
import { interactionPath, protectedCommand } from './global_addons/command_paths.js';
import { auctionTick } from './features/auctions.js';
import { customGuard } from './features/custom_guard.js';
import { counting } from './features/community_plus.js';
import { ticketActivity, expireTickets, closeTicketsOnLeave } from './features/support_panels.js';
import { manifestCommands } from './command_registry.js';
import { verifyCommands } from './global_addons/command_registration.js';
import {translationSelect} from './features/translation.js';
import { prefixCommand } from './features/prefix.js';
import { presenceTick } from './features/presence.js';
import { adaptiveProtection } from './features/legendary_protection.js';
import { voiceXP, resetMemberXP } from './features/legendary_progression.js';
import { eventAction, welcomeImage, voiceText } from './features/community_feature.js';
import {
  Client,
  GatewayIntentBits as I,
  Partials,
  Events,
  REST,
  Routes,
  PermissionFlagsBits as P
} from 'discord.js';
import { migrate, closeDatabase, leaseRuntime, q, ensureGuild } from './global_addons/db.js';
import { config } from './global_addons/config_service.js';
import { cooldown, cooldownMessage } from './global_addons/cooldown_manager.js';
import { AppError, logError } from './global_addons/error_logger.js';
import { createServer } from '../dashboard/api/server.js';
import {runMessagingPanels,onThreadSourceDelete} from './features/messaging_panels.js';
import { messaging, announce } from './features/messaging_events_feature.js';
import {
  xp,
  joinRoles,
  leaveRoles,
  voice,
  reaction,
  counter
} from './features/roles_engagement_feature.js';
import { joinGate } from './features/raid_verify_feature.js';
import { auditEntry } from './features/security_nuke_feature.js';
import { automod, recordCase, send } from './features/automod_logs_feature.js';
import { work } from './global_addons/operation_worker.js';
import { component } from './global_addons/component_router.js';

// Discord gateway intents and client configuration.
const discordToken = [process.env.DISCORD_TOKEN, process.env.DISCORD_BOT_TOKEN, process.env.BOT_TOKEN, process.env.TOKEN].map(value => value?.trim()).find(Boolean);
const intents = [
  I.Guilds,
  I.GuildMessages,
  I.GuildMessageReactions,
  I.GuildMessagePolls,
  I.GuildVoiceStates,
  I.GuildModeration,
  I.GuildExpressions,
  I.GuildInvites,
  I.GuildWebhooks,
  I.GuildScheduledEvents,
  I.AutoModerationExecution,
  I.AutoModerationConfiguration,
  I.GuildIntegrations,
  ...(process.env.MEMBERS_INTENT === 'true' ? [I.GuildMembers] : []),
  ...(process.env.MESSAGE_CONTENT_INTENT === 'true' ? [I.MessageContent] : []),
  ...(process.env.PRESENCE_INTENT === 'true' ? [I.GuildPresences] : [])
];

const client = new Client({
  intents,
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.Reaction,
    Partials.User,
    Partials.Poll,
    Partials.PollAnswer,
    Partials.GuildMember
  ],
  allowedMentions: { parse: [] }
});


client.nexusCommands = new Map(manifestCommands.map((c) => [c.name, c]));

const safe =
  (scope, fn) =>
  async (...a) => {
    try {
      await fn(...a);
    } catch (e) {
      logError(scope, e);
    }
  };

client.on(Events.Error, (e) => logError('gateway', e));
client.on(Events.ShardResume,safe('presence.resume',()=>presenceTick(client,{force:true})));
client.on(Events.ShardReady,safe('presence.reconnect',()=>presenceTick(client,{force:true})));

// Discord command registry is GET-only in the running bot. Changes are applied manually from Termux.
let registrationBusy=false;
let registrationNext=0;
let registrationDelay=60000;
let registrationGeneration=0;
const registrationAuditInterval=5*60*1000;
let registrationRest;
client.nexusRefreshDescriptions=()=>{
 client.nexusCommands=new Map(availableCommandTree(applyDescriptions(manifestCommands)).map(c=>[c.name,c]));
 registrationGeneration++;client.nexusRegistered=false;registrationNext=0;

};
async function verifyNexusCommands(){
 if(!client.isReady()||registrationBusy||Date.now()<registrationNext)return;
 registrationBusy=true;
 const generation=registrationGeneration;
 try{
  const applicationId=client.application?.id??client.user.id;
  const testGuild=process.env.DISCORD_TEST_GUILD?.trim(),scope=testGuild?'test-guild':'global';
  if(process.env.DISCORD_CLIENT_ID&&process.env.DISCORD_CLIENT_ID!==applicationId)console.warn('Nexus command verification: DISCORD_CLIENT_ID differs from the logged-in application.');
  const rest=registrationRest??=new REST({version:'10'}).setToken(discordToken);
  const route=testGuild?Routes.applicationGuildCommands(applicationId,testGuild):Routes.applicationCommands(applicationId);
  console.log('Nexus command read-only verification ('+scope+')');
  const result=await verifyCommands({rest,route,commands:[...client.nexusCommands.values()],contexts:contextCommands,guildScoped:!!testGuild,requestTimeoutMs:60000});
  if(generation===registrationGeneration)client.nexusRegistered=result.ok;
  recordRuntimeEvent('commands.registration',result.ok?'VERIFIED':'PENDING');
  console.log(JSON.stringify({scope:'commands.registration',target:scope,mode:'verify-only',applicationId,...(testGuild?{guildId:testGuild}:{}),...result}));
  if(!result.ok)console.warn('Discord registry differs from the local catalog. No commands changed. Use the separate manual repair/check script.');
  if(result.ok)registrationDelay=60000;
 }catch(error){logError('commands.registration',error);client.nexusRegistered=false;}
 finally{
  registrationBusy=false;
  if(generation===registrationGeneration){registrationNext=Date.now()+(client.nexusRegistered?registrationAuditInterval:registrationDelay);if(!client.nexusRegistered)registrationDelay=Math.min(registrationDelay*2,900000);}
 }
}
// Only a slow read-only audit; no create/update/delete on reconnect or retry.
const registrationTimer=setInterval(()=>void verifyNexusCommands(),60000);
registrationTimer.unref();

client.once(
  Events.ClientReady,
  safe('ready', async () => {
    console.log('Nexus gateway connected');recordRuntimeEvent('gateway','CONNECTED');
    void safe('emoji.initial',()=>fetchApplicationEmojiCatalog(client))();
    void verifyNexusCommands();
    await safe('presence', () => presenceTick(client))();
    void whitelist.reconcile(client);
    whitelist.start(client);
    for (const g of client.guilds.cache.values()) {
      await safe('guild.initial', () => ensureGuild(g))();
      void safe('invite.initial', () => refreshInviteSnapshot(g))();
    }
  })
);

client.on(Events.GuildCreate, safe('guild.add', async g => { if(!await whitelist.check(client,g))return; await ensureGuild(g); void greetInviter(g).then(status=>console.log(JSON.stringify({scope:'inviter.onboarding',status}))).catch(e=>logError('inviter.onboarding',e)); await refreshInviteSnapshot(g); }));
client.on(Events.InviteCreate, safe('invite.create', invite => inviteChanged(invite)));
client.on(Events.InviteDelete, safe('invite.delete', invite => inviteChanged(invite, true)));
client.on(Events.ShardDisconnect, (_event, shardId) => {
  for (const g of client.guilds.cache.values()) if (g.shardId === shardId) forgetInvites(g.id);
});
client.on(Events.ShardResume, safe('invite.resume', async shardId => {
  for (const g of client.guilds.cache.values()) if (g.shardId === shardId) void safe('invite.refresh', () => refreshInviteSnapshot(g))();
}));

client.on(
  Events.GuildDelete,
  safe('guild.remove', (g) => { forgetInvites(g.id); return q('guild.remove', [g.id]); })
);

// Dispatch interactions after checking their permissions and configuration.
async function dispatchInteraction(i) {
  let stopStyle;
  let responseKey, monitorPath;
  const started=Date.now();
  try {
    if(i.isStringSelectMenu()&&i.customId.startsWith('nx:translate:language:'))return await translationSelect(i);
    if (!i.guildId) {
      if (i.isStringSelectMenu() && i.customId.startsWith('nx:ticketrate:')) return await ticketControl(i);
      return;
    }
    if (i.isAutocomplete()) {
      if(await upgradedAutocomplete(i))return;
      if(i.commandName==='studio'){const query=String(i.options.getFocused()).toLowerCase();return i.respond([...availableModules(),...workflowChoices(i.guildId)].filter(([name,m])=>(name+' '+m.description).toLowerCase().includes(query)).slice(0,25).map(([name,m])=>({name:(name+' — '+m.description).slice(0,100),value:name})));}
      if (i.commandName === 'warn' && i.memberPermissions?.has(P.ModerateMembers)) {
        const search = String(i.options.getFocused()).toLowerCase();
        if (!(await config(i.guildId, 'warning_points')).enabled) return i.respond([]);
        const presets = (await q('record.list', [i.guildId, 'warning_presets'])).rows.filter(r => r.data.enabled !== false && r.data.name.toLowerCase().includes(search));
        return i.respond(presets.slice(0, 25).map(r => ({ name: (r.data.name + ' · ' + r.data.points + ' pts').slice(0, 100), value: r.id })));
      }
      if (i.commandName === 'help') {
        const q = String(i.options.getFocused()).toLowerCase();
        return i.respond(
          [...client.nexusCommands.keys()]
            .filter((x) => x.includes(q))
            .slice(0, 25)
            .map((x) => ({ name: x, value: x }))
        );
      }
      return i.respond([]);
    }
    if (i.isContextMenuCommand()) {
      if (contextCommands.some((c) => c.name === i.commandName && c.type === i.commandType)) {
        stopStyle=wrapStudioInteraction(i,'context:'+i.commandName);
        try{return await contextCommand(i);}finally{stopStyle();}
      }
      return;
    }
    if((i.isButton()||i.isUserSelectMenu?.())&&i.customId.startsWith('nx:love:'))return await loveInteraction(i);
    if(i.isButton()&&i.customId.startsWith('nx:raid:'))return await raidInteraction(i);
    if((i.isButton()||i.isModalSubmit())&&/^nx:(gate|captcha|captcha-answer):/.test(i.customId))return await securityInteraction(i);
    if((i.isButton()||i.isModalSubmit())&&i.customId.startsWith('nx:birthday:'))return await birthdayInteraction(i);
    if((i.isButton()||i.isModalSubmit())&&/^nx:secure(?:form)?:/.test(i.customId))return await securePrefixInteraction(i,dispatchInteraction);
    if((i.isButton()||i.isStringSelectMenu())&&i.customId.startsWith('nx:builder:'))return await builderInteraction(i,(member,command)=>dispatchBuilderCommand(member,command,dispatchInteraction));
    if(i.isStringSelectMenu()&&i.customId.startsWith('nx:ownerflow:'))return await workflowComponent(i);
    if ((i.isButton()||i.isModalSubmit())&&/^(nx:announce:|nx:invite-page:)/.test(i.customId))return await upgradedComponent(i);
    if (i.isButton() || i.isModalSubmit() || i.isStringSelectMenu() || i.isUserSelectMenu?.()) {
      stopStyle=wrapStudioInteraction(i,studioComponentKey(i.customId),{component:true});
      try{await component(i);}finally{stopStyle();}
      return;
    }
    if (!i.isChatInputCommand()) {
      return;
    }
    const c = client.nexusCommands.get(i.commandName);
    if (!c) {
      return;
    }
    const path = interactionPath(i);
    if(deregisteredPath(path))throw new AppError('Command unavailable',403);
    monitorPath=path;
    await i.deferReply(deferVisibility(privateCommand(path)));
    await ensureGuild(i.guild);
    const s = await config(i.guildId, 'settings');
    checkGlobalBlacklist(path,i);
    if (!protectedCommand(path) && c.name!=='ignore' && ignoredCommand(s,i.member,i.channelId)) throw new AppError('Commands are not available for your role, account, or this channel.',403);
    const modSettings=await config(i.guildId,'moderation_plus');
    if(modSettings.configured&&!protectedCommand(path)&&c.name!=='ignore'){
      const staff=i.guild.ownerId===i.user.id||i.memberPermissions?.has(P.Administrator)||i.memberPermissions?.has(P.ModerateMembers)||[...modSettings.administratorRoles,...modSettings.moderatorRoles].some(id=>i.member.roles.cache.has(id));
      if(modSettings.ignoredChannels.includes(i.channelId)||!staff&&modSettings.ignoredRoles.some(id=>i.member.roles.cache.has(id)))throw new AppError('Commands are unavailable for this role or channel',403);
    }
    if (i.nexusPrefix ? !s.prefixEnabled : (!['help', 'settings', 'server', 'privacy', 'backup'].includes(c.name) && !s.slashEnabled)) {
      throw new AppError('Commands are disabled');
    }
    if (c.permission && !i.memberPermissions?.has(c.permission)) {
      throw new AppError('Missing Discord permission', 403);
    }
    if (
      [
        'tictactoe',
        'connect4',
        'rps',
        'trivia',
        'wordguess',
        '8ball',
        'td',
        'slots',
        'flip',
        'bet'
      ].includes(c.name) &&
      !(await config(i.guildId, 'games')).enabled
    ) {
      throw new AppError('Games disabled');
    }
    if (['slots', 'flip', 'bet'].includes(c.name) && !(await config(i.guildId, 'games')).chance) {
      throw new AppError('Free chance simulations disabled');
    }
    if (c.module && !((c.module==='tickets'&&i.commandName==='ticket')||(c.module==='forms'&&i.commandName==='form')) && !(await config(i.guildId, c.module)).enabled && !await engagementModuleEnabled(i.guild,c.module)) {
      throw new AppError('Feature disabled by server admin');
    }
    // Ignore legacy administrator restrictions on the owner-only backup command.
    const currentSetting = c.name === 'backup' || path.startsWith('auto.wlcm.') ? undefined : (await q('record.command_settings.get', [i.guildId, c.name])).rows[0]?.data;
    let legacySetting;
    if ((c.legacyPath||c.previousCommand) && !currentSetting) {
      for (const oldPath of ['nexus', c.legacyPath, c.previousCommand].filter(Boolean)) {
        const old = (await q('record.command_settings.get', [i.guildId, oldPath])).rows[0]?.data;
        if (old) legacySetting = old;
        if (old?.enabled === false || (old?.channel && old.channel !== i.channelId) ||
            (old?.allowRole && !i.member.roles.cache.has(old.allowRole)) ||
            (old?.denyRole && i.member.roles.cache.has(old.denyRole))) throw new AppError('Command restricted by existing configuration');
      }
    }
    // Preserve saved restrictions from old command paths after the rename.
    const migratedPath = c.name==='server'?'nexus'+path.slice(6):c.name==='lb'?'nexus.rankings'+path.slice(2):c.name==='social'||c.name==='tools'?'nexus.'+path.split('.').slice(1).join('.'):null;
    const aliases=previousCommandPaths(path,path==='leaderboard'?i.options.getString('period',false)??'overall':undefined);
    if((migratedPath||aliases.length)&&!protectedCommand(path)){
      for(const oldPath of [...new Set([...(migratedPath?['nexus',migratedPath]:[]),...aliases])]){
        const old=(await q('record.command_settings.get',[i.guildId,oldPath])).rows[0]?.data;
        if(old){
          if(old.enabled===false||(old.channel&&old.channel!==i.channelId)||(old.allowRole&&!i.member.roles.cache.has(old.allowRole))||(old.denyRole&&i.member.roles.cache.has(old.denyRole))) throw new AppError('Command restricted by existing configuration');
          legacySetting=old;
        }
      }
    }
    const base = currentSetting,
      child =
        path !== c.name && !protectedCommand(path) && !path.startsWith('auto.wlcm.')
          ? (await q('record.command_settings.get', [i.guildId, path])).rows[0]?.data
          : null;
    if (
      base?.enabled === false ||
      (base?.channel && base.channel !== i.channelId) ||
      (base?.allowRole && !i.member.roles.cache.has(base.allowRole)) ||
      (base?.denyRole && i.member.roles.cache.has(base.denyRole))
    ) {
      throw new AppError('Parent command restricted');
    }
    const o = child ?? base ?? legacySetting;
    if (
      o?.enabled === false ||
      (o?.channel && o.channel !== i.channelId) ||
      (o?.allowRole && !i.member.roles.cache.has(o.allowRole)) ||
      (o?.denyRole && i.member.roles.cache.has(o.denyRole))
    ) {
      throw new AppError('Command restricted');
    }
    const policies=await commandPolicies(i.guildId),mode=i.nexusPrefix?'prefix':'slash';
    if(!commandPolicyDecision(policies,mode,c.category,path,i.member,i.channelId,i.guild)||aliases.some(oldPath=>!commandPolicyDecision(policies,mode,c.category,oldPath,i.member,i.channelId,i.guild)))throw new AppError('Command disabled or restricted by server policy');
    const ownerCooldown=Math.max(checkCommandPolicy(c.name,i),path===c.name?0:checkCommandPolicy(path,i));
    if (!(await cooldown(i.guildId, 'cmd:' + path, i.user.id, Math.max(ownerCooldown,o?.cooldown ?? s.commandCooldown)))) {
      throw new AppError(await cooldownMessage(i.guildId, 'cmd:' + path, i.user.id, path));
    }
    responseKey=path;
    stopStyle=['text.cowsay','translate.setting','translate.now'].includes(path)?()=>{}:wrapStudioInteraction(i,'command:'+path,{prefix:s.prefix});
    i.nexusEffectivePrefix=s.prefix;
    await c.run(i);
    stopStyle();
    if(monitorPath){recordCommandUsage(monitorPath,true,Date.now()-started);monitorPath=null;}
    // Only completed, non-administrative informational/fun commands qualify.
    if(['Fun','Utilities','Statistics','Leveling'].includes(c.category)&&!c.permission&&!protectedCommand(path)&&!i.user.bot){
      await safe('economy.commandReward',async()=>{
        const economy=await config(i.guildId,'economy');
        if(economy.commandCoinsEnabled&&!economy.chatExcludedChannels.includes(i.channelId)&&!economy.chatExcludedRoles.some(id=>i.member.roles.cache.has(id)))await activityCoins(i.guildId,i.user.id,'command',i.id,economy.commandCoins,economy.commandCoinCooldown);
      })();
    }
  } catch (e) {
    if(monitorPath)recordCommandUsage(monitorPath,false,Date.now()-started);
    logError('interaction', e);
    const content =
      e instanceof AppError ? e.message : 'Action failed. Verify bot permissions and server logs.';
    stopStyle?.();
    if(i.nexusPrefix) await i.prefixFailure(content).catch(()=>{});
    else await sendInteractionError(i, content,responseKey??(i.isChatInputCommand?.()?interactionPath(i):null)).catch(() => {});
  }
}
client.on(Events.InteractionCreate, safe('interaction.dispatch',dispatchInteraction));

async function admittedJoinEffects(m){
    await safe('auto.nickname',()=>applyAutoNickname(m))();
    void safe('casual.welcome', () => sendCasualWelcome(m))();
    void safe('owner.workflow.join',()=>workflowEvent('join',m.guild,m.user,m,null))();
    for (const fn of [
      () => joinRoles(m),
      () => syncServerTag(m),
      () => welcomeImage(m),
      () => eventAction('join', m.guild, m.user),
      () => queueActions(m.guild, 'join', m.user, {}, m.id + ':' + m.joinedTimestamp),
      () => announce('join', m.guild, m.user),
      () => announce('welcome_dm', m.guild, m.user)
    ]) await safe('join.effect',fn)();
}
setAdmissionEffects(admittedJoinEffects);
client.on(Events.GuildMemberAdd,safe('member.join',async m=>{
    await ensureGuild(m.guild);
    const raid=await raidObserve(m); // admission fails closed if the raid state cannot be read
    void safe('invite.join',()=>inviteJoin(m))();
    await safe('analytics.join',()=>activity(m.guild,'joins',{user:m.id,member:m}))();
    if(await joinGate(m,raid??null))await admittedJoinEffects(m);
}));
client.on(Events.UserUpdate,safe('server.user.update',async (oldUser,newUser)=>{
  const nameChanged=oldUser.username!==newUser.username||oldUser.globalName!==newUser.globalName;
  const tagChanged=JSON.stringify(oldUser.primaryGuild)!==JSON.stringify(newUser.primaryGuild);
  if(!nameChanged&&!tagChanged)return;
  for(const g of client.guilds.cache.values()){
    const m=g.members.cache.get(newUser.id);
    if(!m)continue;
    if(nameChanged)await safe('security.username',()=>usernameAdmission(m))();
    if(tagChanged&&await isAdmitted(m))await safe('server.tag.sync',()=>syncServerTag(m,true,newUser))();
  }
}));

client.on(
  Events.GuildMemberRemove,
  safe('member.leave', async (m) => {
    void safe('invite.leave', () => inviteLeave(m))();
    await safe('admission.leave',()=>admissionLeave(m))();
    await safe('analytics.leave', () => activity(m.guild, 'leaves', { user: m.id, member:m }))();
    await safe('ticket.member.leave',()=>closeTicketsOnLeave(m))();
    await safe('xp.leave',()=>resetMemberXP(m.guild,m.id))();
    await leaveRoles(m);
    await eventAction('leave', m.guild, m.user);
    await queueActions(m.guild, 'leave', m.user);
    await announce('leave', m.guild, m.user);

  })
);

client.on(
  Events.GuildBanAdd,
  safe('ban', async (b) => {
    await announce('ban', b.guild, b.user);
    await queueActions(b.guild, 'ban', b.user);

  })
);

client.on(
  Events.GuildBanRemove,
  safe('unban', async (b) => {
    await queueActions(b.guild, 'unban', b.user);

  })
);

client.on(
  Events.GuildMemberUpdate,
  safe('member.update', async (o, m) => {
    await safe('security.screening',()=>screeningAdmission(o,m))();
    if(o.nickname!==m.nickname||o.user.username!==m.user.username||o.user.globalName!==m.user.globalName)await safe('security.username',()=>usernameAdmission(m))();
    if(!await isAdmitted(m)){await safe('security.role.hold',()=>enforceAdmissionHold(o,m))();return;}
    await safe('auto.nickname',()=>applyAutoNickname(m,o))();
    await safe('role.trigger',()=>roleTrigger(m,o))();
    await safe('temporary.roles',()=>observeTemporaryRoles(o,m))();
    await safe('persistent.roles',()=>observePersistentRoles(o,m))();
    await safe('panel.role.detach',()=>detachExpiredPanelGrants(o,m))();
    await safe('shop.role.detach',()=>detachShopRoles(o,m))();
    if (JSON.stringify(o.user.primaryGuild) !== JSON.stringify(m.user.primaryGuild)) await safe('server.tag', () => syncServerTag(m,true,m.user))();
    if (o.communicationDisabledUntilTimestamp !== m.communicationDisabledUntilTimestamp) {
      await queueActions(
        m.guild,
        m.isCommunicationDisabled() ? 'timeout' : 'timeout_removed',
        m.user,
        {},
        m.id + ':timeout:' + m.communicationDisabledUntilTimestamp
      );
    }
    for (const r of m.roles.cache.values()) {
      if (!o.roles.cache.has(r.id)) {
        void safe('owner.workflow.role',()=>workflowEvent('role_added',m.guild,m.user,m,null,{...roleValues(r),'role.added':r.toString()}))();
        await queueActions(
          m.guild,
          'role_added',
          m.user,
          { role: r.id },
          m.id + ':add:' + r.id + ':' + Math.floor(Date.now() / 1000)
        );
      }
    }
    for (const r of o.roles.cache.values()) {
      if (!m.roles.cache.has(r.id)) {
        await queueActions(
          m.guild,
          'role_removed',
          m.user,
          { role: r.id },
          m.id + ':remove:' + r.id + ':' + Math.floor(Date.now() / 1000)
        );
      }
    }
    if (!o.premiumSince && m.premiumSince) {
      await announce('boost', m.guild, m.user);
      await eventAction('boost', m.guild, m.user);
      await queueActions(m.guild, 'boost', m.user);
    }
  })
);

client.on(
  Events.MessageCreate,
  safe('message', async (m) => {
    if(m.guild&&!m.webhookId&&!m.system)await safe('analytics.message',()=>activity(m.guild,'messages',{user:m.author.id,channel:m.channelId,member:m.member,bot:m.author.bot}))();
    if(m.guild&&!m.system&&await singleHoneypotMessage(m))return;
    if(m.guild&&!m.system&&(!m.author.bot||m.webhookId)&&await nextAutoMod(m))return;
    if (!m.guild || m.author.bot || m.webhookId || m.system) {
      if(m.guild)await safe('panels.bot_message',()=>runMessagingPanels(m,{respondOnly:true}))();
      return;
    }

    const nextSettings=await config(m.guildId,'automod_next');
    if(!nextSettings.configured){
      const heat = await config(m.guildId, 'heat_system');
      if (heat.enabled) {
        if (await heatMessage(m, heat)) return;
      } else if ((await automod(m)) || (await adaptiveProtection(m)) || (await customGuard(m))) return;
    }
    if (await honeypotMessage(m)) {
      return;
    }
    const policy = await config(m.guildId, 'moderation_plus');
    if (
      policy.enabled &&
      policy.imageOnly.includes(m.channelId) &&
      !m.member.permissions.has(P.ManageMessages) &&
      !m.attachments.some((a) => a.contentType?.startsWith('image/'))
    ) {
      if (m.deletable) {
        await m.delete();
      }
      return;
    }
    const h = await config(m.guildId, 'honeypot');
    if (!h.singleTrap && h.enabled && h.channel === m.channelId && !m.member.permissions.has(P.ManageMessages)) {
      await send(m.guild, h.log, 'Honeypot triggered by ' + m.author.id);
      if (h.action === 'timeout' && m.member.moderatable) {
        await m.member.timeout(600000, 'Configured honeypot');
        await recordCase(m.guild, m.author.id, client.user.id, 'honeypot', 'Trap channel message');
      }
      return;
    }
    await safe('actions.message', () =>
      queueActions(m.guild, 'message', m.author, { channel: m.channelId, text: m.content }, m.id)
    )();
    await safe('ticket.activity', () => ticketActivity(m))();
    if (await counting(m)) {
      return;
    }
    await safe('prefix', () => prefixCommand(m,dispatchInteraction))();
    await safe('owner.workflow.message',()=>workflowEvent('message',m.guild,m.author,m.member,m.channel,{'message.id':m.id,'message.content':m.content,'message.author':m.author.username,'message.author.id':m.author.id,'message.author.mention':m.author.toString(),'message.jump_url':m.url,'message.attachment_count':m.attachments.size},m.content))();
    await safe('command.trigger', () => prefixTrigger(m))();
    await safe('message.trigger', () => messageTrigger(m))();
    await safe('automatic.roast', () => automaticRoast(m))();
    if (m.member) await safe('server.tag', () => syncServerTag(m.member, false))();
    await safe('messaging', () => messaging(m))();
    await xp(m);
  })
);

client.on(
  Events.VoiceStateUpdate,
  safe('voice', async (o, s) => {
    await voice(o, s);
    await voiceText(o, s);

  })
);

client.on(
  Events.MessageReactionAdd,
  safe('reaction.add', (r, u) => reaction(r, u, true))
);

client.on(
  Events.MessageReactionRemove,
  safe('reaction.remove', (r, u) => reaction(r, u, false))
);

client.on(
  Events.MessageDelete,
  safe('actions.delete', (m) =>
    m.guild && m.author && !m.author.bot
      ? queueActions(m.guild, 'message_deleted', m.author, { channel: m.channelId }, m.id)
      : null
  )
);

client.on(Events.MessageReactionRemoveAll,safe('starboard.clear',m=>starboardMessageChanged(m,client.user.id)));
client.on(Events.MessageReactionRemoveEmoji,safe('starboard.clear_emoji',r=>starboardMessageChanged(r.message,client.user.id)));
client.on(Events.MessageDelete,safe('panels.thread_source_delete',onThreadSourceDelete));
client.on(Events.GuildAuditLogEntryCreate, safe('audit', auditEntry));
client.on(Events.GuildAuditLogEntryCreate, safe('invite.audit', inviteAudit));

registerDiscordLogging(client, safe);

// Validate environment and acquire the runtime lease before starting services.
let instanceLock, server, leaseMonitor, gatewayStartup;
let startupStage='public-url';
try {
  const publicUrl = new URL(process.env.PUBLIC_URL ?? 'http://localhost:3000');
  if(publicUrl.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(publicUrl.hostname))throw Object.assign(Error('PUBLIC_URL must use HTTPS outside localhost'),{code:'INVALID_PUBLIC_URL'});
  startupStage='database';
  await retryStartup('database',migrate);
  await restorePublishedBackup();
  startupStage='studio';
  await retryStartup('studio',loadStudio);
  startupStage='management';
  await retryStartup('management',loadManagement);
  client.nexusRefreshDescriptions();
  // A new deployment may start while the previous process's lease is expiring.
  startupStage='runtime.lease';
  instanceLock=await retryStartup('runtime.lease',leaseRuntime,{attempts:10,initialDelay:3000,maxDelay:20000});
  startupStage='jobs.recovery';
  await retryStartup('jobs.recovery',()=>q('job.mark_interrupted'));
  if(Date.now()>=instanceLock.expiresAt-5000)throw Object.assign(Error('Startup lease expired'),{code:'RUNTIME_LEASE_EXPIRED'});
  startupStage='http';
  server=createServer(client);
  await new Promise((resolve,reject)=>{
    server=server.listen(Number(process.env.PORT??3000),'0.0.0.0',resolve);
    server.once('error',reject);
  });
  console.log('Nexus dashboard listening');
  server.on('error',error=>logError('http.listener',error));
} catch(error) {
  logError('startup.'+startupStage,error);
  if(instanceLock)await instanceLock.release().catch(()=>{});
  await closeDatabase().catch(()=>{});
  process.exit(1);
}

// Set up the lifecycle after the remaining timers and shutdown function below.
// Background operation worker.
let busy = false;

const tick = setInterval(async () => {
  if (busy) {
    return;
  }
  busy = true;
  try {
    await work(client);
    if(client.isReady())for(const g of client.guilds.cache.values()){await safe('security.admission.tick',()=>admissionTick(g))();await safe('raid.tick',()=>raidTick(g))();}
  } catch (e) {
    logError('worker', e);
  } finally {
    busy = false;
  }
}, 5000);

// Periodic cleanup and per-server maintenance.
// Social feed checks are separate from the five-minute housekeeping timer.
let socialFeedBusy=false;
setInterval(async()=>{if(socialFeedBusy||!client.isReady())return;socialFeedBusy=true;try{for(const g of client.guilds.cache.values())await safe('subscriptions',()=>subscriptionTick(g))()}finally{socialFeedBusy=false}},60000);
let feedBusy = false;

const periodic = setInterval(async () => {
  if (feedBusy || !client.isReady()) {
    return;
  }
  feedBusy = true;
  try {
    await safe('emoji.refresh',()=>fetchApplicationEmojiCatalog(client))();
    await q('session.cleanup');
    await q('oauth.cleanup');
    await q('cooldown.cleanup');
    for (const g of client.guilds.cache.values()) {
      await safe('auctions', () => auctionTick(g))();
      await safe('tickets.expire', () => expireTickets(g))();
      await safe('warnings.expire', () => expireWarnings(g))();
      await safe('counter', () => counter(g))();
      await safe('server.tag.reconcile', () => reconcileServerTags(g))();
      await safe('static.counters', () => counterTick(g))();
      await safe('birthday.tick',()=>birthdayTick(g))();
      await safe('starboard.tick',()=>starboardTick(g))();
    }
  } catch (e) {
    logError('periodic', e);
  } finally {
    feedBusy = false;
  }
}, 300000);

// Voice activity sampling and XP.
let voiceBusy = false;

const voiceTimer = setInterval(async () => {
  if (voiceBusy || !client.isReady()) {
    return;
  }
  voiceBusy = true;
  try {
    await voiceXP(client);
    for (const g of client.guilds.cache.values()) {
      await safe('analytics.voice', () => sampleVoice(g))();
      await safe('calendar.panels',()=>calendarTick(g))();
    }
  } catch (e) {
    logError('voice-xp', e);
  } finally {
    voiceBusy = false;
  }
}, 60000);

const presenceTimer = setInterval(
  safe('presence', () => presenceTick(client)),
  15000
);

let closing = false;

// Stop timers, disconnect Discord, close HTTP and release the database lease.
async function shutdown(exitCode = 0) {
  if (closing) {
    return;
  }
  closing = true;
  gatewayStartup?.stop();
  // In a failed startup, a stuck websocket or HTTP connection must not
  // indefinitely prevent release/restart. The runtime lease expires if killed.
  const forceExit = setTimeout(() => process.exit(exitCode || 1), 15000);
  forceExit.unref();
  clearInterval(registrationTimer);
  clearInterval(presenceTimer);
  clearInterval(voiceTimer);
  clearInterval(tick);
  clearInterval(periodic);
  leaseMonitor?.stop();
  try {
    await client.destroy();
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeIdleConnections?.();
    });
  } catch (e) {
    logError('shutdown', e);
    exitCode ||= 1;
  } finally {
    try { await instanceLock.release(); } catch (e) { logError('lease.release', e); }
    try { await closeDatabase(); } catch (e) { logError('database.close', e); }
    clearTimeout(forceExit);
    process.exit(exitCode);
  }
}

leaseMonitor=monitorLease(instanceLock,{
  onError:error=>logError('lease.retry',error),
  onLost:()=>{console.error('Nexus runtime lease lost or expired; stopping safely to prevent concurrent writes');void shutdown(1);}
});
client.on(Events.AutoModerationActionExecution,safe('automod.native.response',nativeAutoModExecution));
if(!closing)gatewayStartup = startGateway(client, {
  token: discordToken,
  onFatal: () => { void shutdown(1); }
});
process.on('SIGTERM', () => { void shutdown(0); });
process.on('SIGINT', () => { void shutdown(0); });


