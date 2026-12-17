import {importLevels} from '../../bot/features/level_import.js';
import {loveStats} from '../../bot/features/lovecalc.js';
import {searchSocial,youtubeSearchSnapshot,youtubeDiagnosticSnapshot} from '../../bot/features/social_providers.js';
import {normalizeFeed} from '../../shared/social_feed_settings.js';
import {raidStatus,raidAction} from '../../bot/features/raid_response.js';
import {lockdownStatus,manageLockdown,settleRoles} from '../../bot/features/lockdown.js';
import {securityOverview} from '../../bot/features/security_overview.js';
import {inviteAnalytics,inviteRanking,inviteCsv,invitePeriod} from '../../bot/features/invite_analytics.js';

import {listBlocklist} from '../../bot/features/blocklist_library.js';
import {nativeAutoModRoutes} from '../../bot/features/native_automod_dashboard.js';
import {gameUsage} from '../../bot/features/minigames_extra.js';
import {colourRoleStatus,syncColourRoles} from '../../bot/features/colour_roles.js';
import {gifLibrary} from '../../bot/features/social_gifs.js';
import {birthdaySetup,birthdaySetupStatus} from '../../bot/features/birthdays.js';
import {policyId,commandPolicies,saveCommandPolicy,validateCommandPolicy} from '../../bot/features/command_policy.js';
import {commandGrant,canManageNative,syncCommandPermissions} from './command_permission_auth.js';
import {giveawaySchedule} from '../../bot/features/community_panel_validation.js';
import {auditFeed,recentChanges} from './audit_feed.js';
import {upcomingWeek} from '../../bot/features/dashboard_week.js';
import {fetchBans,unbanFromDashboard} from '../../bot/features/dashboard_bans.js';
import {adjustMemberXP} from '../../bot/features/xp_adjustment.js';
import {inbox,markMail,dashboardMessages,guildWorkflowSettings,saveGuildWorkflow} from '../../bot/features/owner_management.js';
import { auditDisplayOptions } from '../../shared/log_design.js';
import {cleanupLogs,countCleanup,readRetention,saveRetention} from '../../bot/features/audit_cleanup.js';
import { activeLogEvents,resolveLogSettings } from '../../shared/log_catalog.js';
import { eventLabel } from '../../shared/log_catalog.js';
import { logExample } from '../../bot/features/log_preview_data.js';
import { liveGuildProfile } from '../../bot/features/bot_profile.js';
import { heatStatus } from '../../bot/features/heat_system.js';
import { inviteReport, refreshInviteSnapshot } from '../../bot/features/invite_tracker.js';
import { enforceModeratorPolicy } from '../../bot/features/moderation_plus.js';
import { guardTarget } from '../../bot/global_addons/permission_guard.js';
import { recordCase } from '../../bot/features/automod_logs_feature.js';
import { logEvent } from '../../bot/features/automod_logs_feature.js';
import { logPayload, logEvents, customizeLogPayload } from '../../bot/features/log_rules.js';
import { renderCardPreview } from './card_preview.js';
import { warningEdit } from '../../bot/features/moderation_plus.js';
import {caseFilter} from '../../shared/moderation_settings.js';
import { publishTrap, syncSingleTrap, trapStatus } from '../../bot/features/honeypot_plus.js';
import { startManagedGiveaway, manageGiveaway } from '../../bot/features/giveaway_manager.js';
import {validateTemplate} from '../../bot/global_addons/embed_renderer.js';
import {builderMentions} from '../../bot/global_addons/builder_mentions.js';
import {builderInteractive} from '../../bot/global_addons/builder_actions.js';
import { deliverPayload, deliver, nextZonedOccurrence, localToUtc } from '../../bot/features/delivery.js';
import { rankingPeriod } from '../../bot/features/leaderboard_card.js';
import { analyticsReport } from '../../bot/features/analytics.js';
import { counterTick } from '../../bot/features/static_counters.js';
import { config } from '../../bot/global_addons/config_service.js';
import {
  imageList, listImageCategories, createImageCategory, createPaletteImage,
  uploadImage, uploadImageLink,
  imageBytes,
  editImage,
  removeImage
} from '../../bot/global_addons/template_service.js';
import { dashboardCommandPaths, protectedCommand } from '../../bot/global_addons/command_paths.js';
import { caseMaterials, evidenceFile } from '../../bot/features/case_evidence.js';
import { publishTicketPanel, panelTickets, dashboardTicketAction } from '../../bot/features/support_panels.js';
import { publishPanel, saveAndPublishPanel } from '../../bot/features/role_panels.js';
import { review } from '../../bot/features/recovery_appeals.js';
import { releaseQuarantine } from '../../bot/features/security_nuke_feature.js';
import { backupDiff, restoreNames, backupInventory, createDesignBackup, previewDesign, restoreDesign } from '../../bot/features/backup_restore.js';
import { Router } from 'express';
import { q, ensureGuild, audit, getDatabase } from '../../bot/global_addons/db.js';
import { AppError } from '../../bot/global_addons/error_logger.js';
import { authorizeDashboard, assertScope, readDashboardAccess, saveDashboardAccess } from '../../bot/global_addons/dashboard_access.js';
import { canAccess, configScope, routeScope, grantableScopes, managerScopes } from '../../shared/dashboard_access.js';
import { overview, resources } from '../../bot/global_addons/discord_resources.js';
import { registry, navigation } from '../../bot/global_addons/config_registry.js';
import { getConfig, save } from '../../bot/global_addons/config_service.js';
import {
  collections,
  list,
  writeRecord,
  validateRecord,
  deleteRecord
} from '../../bot/global_addons/collections.js';
import { renderGuildMessage } from '../../bot/global_addons/template_service.js';
import { economyRoutes } from './economy_routes.js';
import { PermissionFlagsBits as P } from 'discord.js';
import { randomUUID } from 'node:crypto';

export function guildRoutes(client) {
  const r = Router();
  // Coalesce concurrent *read* verification only. No completed access cache:
  // writes and later requests always check live authorization.
  const reads=new Map();
  const authorizeRead=(guildId,userId)=>{
    const key=guildId+':'+userId;
    if(reads.has(key))return reads.get(key);
    const pending=authorizeDashboard(client,guildId,userId).finally(()=>reads.delete(key));
    reads.set(key,pending);return pending;
  };
  r.get('/', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const u = req.session.user_data;
    const items = await Promise.all(
      u.guilds.map(async (x) => {
        const live = client.guilds.cache.get(x.id);
        let manageable = false, access = null;
        if (live?.available) {
          try {
            const authorized = await authorizeRead(x.id,u.id);
            access = authorized.access;
            manageable = true;
          } catch {}
        }
        return {
          id: x.id,
          name: live?.name ?? x.name,
          icon:
            live?.iconURL() ??
            (x.icon ? 'https://cdn.discordapp.com/icons/' + x.id + '/' + x.icon + '.png' : null),
          installed: !!live,
          installationKnown: client.isReady() && (!live || live.available),
          manageable,
          access,
          inviteable:
            client.isReady() && !live && (x.owner || !!(BigInt(x.permissions ?? '0') & (P.Administrator | P.ManageGuild)))
        };
      })
    );
    res.json({ items, online: client.isReady(), clientId: process.env.DISCORD_CLIENT_ID ?? null });
  });
  r.use('/:guildId', async (req, res, next) => {
    if (!/^\d{17,22}$/.test(req.params.guildId)) {
      throw new AppError('Invalid server ID');
    }
    if (!req.session.user_data.guilds.some((x) => x.id === req.params.guildId)) {
      throw new AppError('Server was not in the authorized OAuth guild list; sign in again', 403);
    }
    const a = await (['GET','HEAD'].includes(req.method)?authorizeRead(req.params.guildId,req.session.user_data.id):authorizeDashboard(client,req.params.guildId,req.session.user_data.id));
    req.guild = a.guild;
    req.member = a.member;
    req.access = a.access;
    res.set('Cache-Control', 'private, no-store');
    // Check every caller, including native Discord administrators.
    let scope = routeScope(req.method, req.path, req.body);
    if (scope === 'operation') {
      const operationId = req.path.split('/').filter(Boolean)[1];
      const row = (await q('operation.get', [a.guild.id, operationId])).rows[0];
      if (!row) throw new AppError('Operation not found', 404);
      scope = configScope(row.module);
    }
    assertScope(a.access, scope);
    if (!a.access.admin) {
      // Profile artwork is part of the administrator-only profile configuration.
      if (/^\/images\/[^/]+\/?$/.test(req.path) && ['PUT', 'DELETE'].includes(req.method)) {
        const profile = (await getConfig(a.guild.id, 'profile')).value;
        const id = decodeURIComponent(req.path.split('/')[2]);
        if ([profile.avatarId, profile.bannerId].includes(id)) throw new AppError('Administrator required to edit profile artwork', 403);
      }
    }
    // Gateway events already ensure guild records. Reads must not queue a write
    // transaction behind the database-wide mutex. Mutations retain the check.
    if(!['GET','HEAD','OPTIONS'].includes(req.method))await ensureGuild(a.guild);
    next();
  });
  nativeAutoModRoutes(r);
  r.get('/:guildId/blocklist-library',async(req,res)=>res.json(await listBlocklist(req.query)));
  r.get('/:guildId/owner-workflows',async(req,res)=>{if(!req.access.admin)throw new AppError('Administrator required',403);res.json({items:await guildWorkflowSettings(req.guild.id)});});
  r.put('/:guildId/owner-workflows/:key',async(req,res)=>{if(!req.access.admin)throw new AppError('Administrator required',403);await saveGuildWorkflow(req.guild.id,req.params.key,req.body);res.json({saved:true});});
  r.get('/:guildId/inbox',async(req,res)=>res.json({items:await inbox(req.guild.id,req.member.id,req.access),dashboard:dashboardMessages()}));
  r.put('/:guildId/inbox/:id',async(req,res)=>{await markMail(req.guild.id,req.member.id,req.access,req.params.id,req.body.status);res.json({saved:true});});
  r.post('/:guildId/xp-import',async(req,res)=>res.json(await importLevels(req.guild,req.member.id,req.body)));
  r.post('/:guildId/xp-adjust',async(req,res)=>res.json(await adjustMemberXP(req.guild,req.member,req.access,req.body)));
  r.get('/:guildId/love-stats',async(req,res)=>res.json(await loveStats(req.guild.id)));
  r.get('/:guildId/security-overview',async(req,res)=>res.json(await securityOverview(req.guild)));
  r.get('/:guildId/access', (req, res) => res.json(req.access));
  r.get('/:guildId/announcement-status', async(req,res)=>{
    const modules=['join','leave','ban','boost','role_reward'].filter(key=>canAccess(req.access,configScope(key)));
    const results=await Promise.allSettled(modules.map(async key=>[key,await getConfig(req.guild.id,key)]));
    res.json({records:Object.fromEntries(results.filter(x=>x.status==='fulfilled').map(x=>x.value)),unavailable:modules.filter((_,i)=>results[i].status==='rejected')});
  });
  r.get('/:guildId/dashboard-access', async (req, res) => {
    assertScope(req.access, 'Dashboard Access');
    await req.guild.roles.fetch();
    res.json({
      ...(await readDashboardAccess(req.guild.id)),
      grantableScopes, managerScopes,
      administratorRoles: req.guild.roles.cache.filter(role => role.permissions.has(P.Administrator)).map(role => ({ id: role.id, name: role.name, color: role.hexColor })),
      roles: req.guild.roles.cache.filter(role => role.id !== req.guild.id && !role.managed && !role.permissions.has(P.Administrator)).map(role => ({
        id: role.id, name: role.name, color: role.hexColor, position: role.position
      }))
    });
  });
  r.put('/:guildId/dashboard-access', async (req, res) => {
    assertScope(req.access, 'Dashboard Access');
    if (req.body.confirm !== true) throw new AppError('Confirm dashboard access changes');
    await req.guild.roles.fetch();
    const result = await saveDashboardAccess(req.guild, req.member.id, req.body.rules, req.body.revision);
    if(req.params.module==='honeypot'&&result.value.singleTrap)try{result.deployment=await syncSingleTrap(req.guild,result)}catch(e){result.deploymentError=e.message;}
    res.json(result);
    await logEvent(req.guild, 'dashboard_config_update', 'Dashboard access rules changed', null, req.member.id, { fields: { Module: 'Dashboard Access', 'Configured roles': result.rules.length } }).catch(() => {});
  });
  r.get('/:guildId/bot-profile', async (req, res) => res.json(await liveGuildProfile(req.guild)));
  r.get('/:guildId/images', async (req, res) => res.json({ items: await imageList(req.guild.id), categories:await listImageCategories(req.guild.id) }));
  r.post('/:guildId/images/categories', async(req,res)=>{
    const out=await createImageCategory(req.guild.id,req.body.name);
    await audit(req.guild.id,req.member.id,'image.category.create',out);
    res.json(out);
  });
  r.post('/:guildId/images', async (req, res) => {
    const out = req.body.paint ? await createPaletteImage(req.guild.id,req.body.name,req.body.category,req.body.paint) : req.body.url ? await uploadImageLink(req.guild.id,req.body.name,req.body.url,req.body.category) : await uploadImage(req.guild.id, req.body.name, req.body.base64, req.body.category);
    await audit(req.guild.id, req.member.id, 'image.upload', { id: out.id });
    res.json(out);
  });
  r.get('/:guildId/images/:id', async (req, res) => {
    const b = await imageBytes(req.guild.id, req.params.id);
    if (!b) {
      throw new AppError('Image not found', 404);
    }
    res.set('Cache-Control', 'private, no-store');
    res.type('image/png').send(b);
  });
  r.put('/:guildId/images/:id', async (req, res) => {
    await editImage(req.guild.id, req.params.id, req.body.name, req.body.category);
    res.json({ ok: true });
  });
  r.delete('/:guildId/images/:id', async (req, res) => {
    await removeImage(req.guild.id, req.params.id);
    res.json({ ok: true });
  });
  r.post('/:guildId/cards/preview', async (req, res) => {
    const { module, value } = req.body ?? {};
    const png = await renderCardPreview(module, value, req.guild, req.member.user);
    res.set('Cache-Control', 'private, no-store');
    res.json({ image: png.toString('base64') });
  });
  r.get('/:guildId/analytics', async (req, res) =>
    res.json(await analyticsReport(req.guild, req.query.from, req.query.to))
  );
  r.get('/:guildId/game-usage',async(req,res)=>res.json(await gameUsage(req.guild)));
  r.get('/:guildId/colour-roles',async(req,res)=>res.json(await colourRoleStatus(req.guild)));
  r.post('/:guildId/colour-roles',async(req,res)=>{if(req.body.confirm!==true)throw new AppError('Confirmation required',400);res.json(await syncColourRoles(req.guild,req.member.id,req.body.provisionNew===true));});
  r.get('/:guildId/social-gifs',async(req,res)=>res.json({items:await gifLibrary(String(req.query.action??''),String(req.query.q??''))}));
  r.get('/:guildId/birthday-setup',async(req,res)=>res.json(await birthdaySetupStatus(req.guild)));
  r.post('/:guildId/birthday-setup',async(req,res)=>{if(req.body.confirm!==true)throw new AppError('Confirmation required');res.json(await birthdaySetup(req.guild,req.member.id,'publish'));});
  r.delete('/:guildId/birthday-setup',async(req,res)=>res.json(await birthdaySetup(req.guild,req.member.id,'remove')));
  r.get('/:guildId/counters', async (req, res) =>
    res.json({
      items: await getDatabase()
        .collection('counter_deployments')
        .find({ guild_id: req.guild.id }, { projection: { _id: 0 } })
        .toArray()
    })
  );
  r.post('/:guildId/counters/:id/update', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Confirmation required');
    }
    await counterTick(req.guild, req.params.id, req.member.id);
    res.json({ ok: true });
  });
  r.get('/:guildId/giveaways', async (req, res) =>
    res.json({ items: await list(req.guild.id, 'giveaways') })
  );
  r.post('/:guildId/giveaways', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Confirmation required');
    }
    if(req.body.panelId){const row=(await list(req.guild.id,'giveaway_panels')).find(x=>x.id===req.body.panelId);if(!row||row.revision!==req.body.revision)throw new AppError('Save the latest panel first',409);const dates=giveawaySchedule(row.data);return res.json(await startManagedGiveaway(req.guild,{...row.data,...dates,absoluteEnd:dates.end,panelId:row.id,panelRevision:row.revision},req.member.id));}
    if(req.body.data?.panelId||req.body.data?.absoluteEnd)throw new AppError('Invalid giveaway metadata');
    res.json(await startManagedGiveaway(req.guild, req.body.data, req.member.id));
  });
  r.post('/:guildId/giveaways/:id/:action', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Confirmation required');
    }
    res.json(await manageGiveaway(req.guild, req.params.id, req.params.action, req.member.id));
  });
  r.post('/:guildId/honeypots/:id/publish', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Confirmation required');
    }
    res.json(await publishTrap(req.guild, req.params.id, req.member.id));
  });
  r.get('/:guildId/heat', async (req, res) => res.json(await heatStatus(req.guild.id)));
  r.get('/:guildId/invites', async (req, res) => {
    const member = String(req.query.member ?? '');
    if (member && !/^\d{17,22}$/.test(member)) throw new AppError('Invalid member ID');
    const page = Math.floor(Math.max(0, Math.min(1000, Number(req.query.page) || 0)));
    res.json(await inviteReport(req.guild.id, { page, member }));
  });
  const inviteRequests=new Map();
  const inviteThrottle=(req,kind,ms)=>{const key=req.guild.id+':'+req.member.id+':'+kind,now=Date.now();if((inviteRequests.get(key)??0)>now)throw new AppError('Please wait before repeating this invite action',429);if(inviteRequests.size>2000)for(const [k,v] of inviteRequests){if(v<=now)inviteRequests.delete(k);if(inviteRequests.size<=1800)break;}if(inviteRequests.size>=2500)inviteRequests.delete(inviteRequests.keys().next().value);inviteRequests.set(key,now+ms);};
  r.get('/:guildId/invites/analytics',async(req,res)=>res.json(await inviteAnalytics(req.guild,invitePeriod(req.query.period??'30'))));
  r.get('/:guildId/invites/leaderboard',async(req,res)=>res.json(await inviteRanking(req.guild,invitePeriod(req.query.period),Math.max(0,Math.floor(Number(req.query.page)||0)))));
  r.get('/:guildId/invites/export',async(req,res)=>{inviteThrottle(req,'csv',60000);res.json({csv:await inviteCsv(req.guild.id,invitePeriod(req.query.period))});});
  r.post('/:guildId/invites/test',async(req,res)=>{
    const {channel,content}=req.body??{};
    if(typeof content!=='string'||!content.trim()||content.length>1950||typeof channel!=='string')throw new AppError('Choose a channel and enter a valid test message');
    inviteThrottle(req,'test',5000);
    await deliverPayload(req.guild,{channel,delivery:'bot'},{content:'[Test] '+content,allowedMentions:{parse:[],repliedUser:false}},req.member);
    res.json({ok:true});
  });
  r.post('/:guildId/invites/refresh', async (req, res) => {
    if (req.body.confirm !== true) throw new AppError('Confirmation required');
    await refreshInviteSnapshot(req.guild);
    res.json(await inviteReport(req.guild.id));
  });
  r.get('/:guildId/warning-actions', async (req, res) => {
    res.json({ items: await getDatabase().collection('warning_actions').find({ guild_id: req.guild.id }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(100).toArray() });
  });
  r.get('/:guildId/warnings', async (req, res) => {
    const cases = getDatabase().collection('cases');
    const filter = { guild_id: req.guild.id, kind: 'warn' };
    const target = String(req.query.target ?? '');
    if (target) {
      if (!/^\d{17,22}$/.test(target)) throw new AppError('Invalid member ID');
      filter.target = target;
    }
    const page = Math.max(0, Math.min(1000, Number(req.query.page) || 0));
    res.json({ items: await cases.find(filter, { projection: { _id: 0 } }).sort({ id: -1 }).skip(Math.floor(page) * 100).limit(100).toArray() });
  });
  r.post('/:guildId/warnings', async (req, res) => {
    const { target, reason, points, preset, confirm } = req.body;
    if (confirm !== true || typeof target !== 'string' || !/^\d{17,22}$/.test(target) || typeof reason !== 'string' || !reason.trim() || reason.length > 1000 || (preset != null && typeof preset !== 'string')) throw new AppError('Valid target, reason and confirmation required');
    const member = await req.guild.members.fetch(target);
    const interaction = { guildId: req.guild.id, guild: req.guild, user: req.member.user, member: req.member, client, channelId: null };
    guardTarget(interaction, member);
    await enforceModeratorPolicy(interaction, member);
    const id = await recordCase(req.guild, target, req.member.id, 'warn', reason, { points, preset });
    res.json({ id });
  });
  r.post('/:guildId/warnings/:id/:action', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Confirmation required');
    }
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new AppError('Invalid case');
    }
    await warningEdit(req.guild, id, req.params.action, req.body.points, req.member.id);
    res.json({ ok: true });
  });
  r.get('/:guildId/feed-status', async (req, res) =>
    res.json({
      items: await getDatabase()
        .collection('feed_subscription_status')
        .find({ guild_id: req.guild.id }, { projection: { _id: 0 } })
        .toArray()
    })
  );
  r.post('/:guildId/log-test',async(req,res)=>{
    const event=String(req.body.event??''),c=await config(req.guild.id,'logs');
    if(!activeLogEvents.includes(event))throw new AppError('Invalid event');
    
    const hierarchy=resolveLogSettings(c,event);
    const channel=req.body.channel||hierarchy.channel;
    if(typeof channel!=='string'||!/^\d{17,22}$/.test(channel))throw new AppError('Select a valid log channel');
    const delivery=c.deliveryMode==='webhook'?'webhook':'bot';
    const destination=await req.guild.channels.fetch(channel);
    const sample=logExample(event);
    const payload=customizeLogPayload(logPayload(event,'TEST • example data only',sample.channel,sample.user,{...sample.details,messageLink:undefined,attachments:[],beforeAttachments:[],title:'TEST · '+(sample.details.title??eventLabel(event)),actorId:req.member.id,actorName:req.member.user?.tag??req.member.displayName,actorAvatar:req.member.user?.displayAvatarURL?.(),fields:{...sample.details.fields,Mode:delivery}},false,hierarchy.item),{...hierarchy.item,title:'TEST · '+(hierarchy.item.title||sample.details.title||eventLabel(event))});
    await deliverPayload(req.guild,{channel,delivery,webhookName:'Nexus Audit'},payload,req.member,destination);
    res.json({ok:true});
  });
  r.get('/:guildId/log-preview', (req, res) => {
    const event = String(req.query.event ?? 'message_edit');
    if (!logEvents.includes(event)) throw new AppError('Invalid event');
    const selected=event==='messages'?'message_edit':event;
    const sample=logExample(selected);
    const options={};
    for(const key of [...Object.keys(auditDisplayOptions),'timestamp']){
      if(req.query[key]==='true'||req.query[key]==='false')options[key]=req.query[key]==='true';
    }
    for(const [key,max] of [['title',256],['description',1000],['color',7]]){
      if(typeof req.query[key]==='string')options[key]=req.query[key].slice(0,max);
    }
    const payload=customizeLogPayload(logPayload(selected,'Preview · fictional example',sample.channel,sample.user,sample.details,req.query.content==='true',options),options);
    // No Buffer data gets sent to the dashboard; show overflow filenames only.
    res.json({...payload,files:payload.files?.map(file=>({name:file.name}))});
  });
  r.get('/:guildId/log-status', async (req, res) =>
    res.json({
      items: await getDatabase()
        .collection('log_rule_status')
        .find({ guild_id: req.guild.id,id:{$in:activeLogEvents} }, { projection: { _id: 0 } })
        .toArray()
    })
  );
  r.get('/:guildId/week',async(req,res)=>res.json(await upcomingWeek(req.guild.id,req.access)));
  r.get('/:guildId/overview', async (req, res) => {
    const o = overview(req.guild);
    const configs = (await q('config.list', [req.guild.id])).rows.filter(row => canAccess(req.access, configScope(row.module)));
    res.json({
      ...o,
      enabled: configs.filter((x) => x.value.enabled).length,
      configured: configs.length,
      features: configs.map(x=>({module:x.module,title:registry[x.module]?.title??x.module,enabled:typeof x.value?.enabled==='boolean'?x.value.enabled:null}))
    });
  });
  r.get('/:guildId/capabilities', (req, res) => res.json(overview(req.guild)));
  r.get('/:guildId/resources/members', async (req, res) => {
    const query = String(req.query.q ?? '').trim().slice(0, 80);
    if (query.length < 2) return res.json({items: []});
    const members = /^\d{17,22}$/.test(query)
      ? [await req.guild.members.fetch({user:query,force:true}).catch(()=>null)].filter(Boolean)
      : [...(await req.guild.members.search({query,limit:20})).values()];
    res.json({items:members.map(m=>({id:m.id,name:m.displayName,username:m.user.username,avatar:m.displayAvatarURL({size:32})}))});
  });
  r.get('/:guildId/resources', async (req, res) =>
    res.json(await resources(req.guild, req.query.refresh === '1'))
  );
  r.get('/:guildId/sync/status', async (req, res) =>
    res.json({
      online: client.isReady(),
      changes: recentChanges((await q('audit.list',[req.guild.id])).rows,req.guild,req.access),
      operations: (await q('operation.list', [req.guild.id])).rows.filter(row => canAccess(req.access, configScope(row.module))),
      jobs: req.access.owner ? (await q('job.list', [req.guild.id])).rows : []
    })
  );
  r.post('/:guildId/sync/refresh', async (req, res) => res.json(await resources(req.guild, true)));
  r.get('/:guildId/config/history', async (req, res) =>
    res.json({ items: (await q('revision.list', [req.guild.id])).rows })
  );
  r.get('/:guildId/config/:module', async (req, res) =>
    res.json(await getConfig(req.guild.id, req.params.module))
  );
  r.put('/:guildId/config/:module', async (req, res) => {
    await resources(req.guild, true);
    const previous = req.params.module === 'invite_tracker' ? await getConfig(req.guild.id, 'invite_tracker') : null;
    if(req.params.module==='honeypot'&&req.body.value?.singleTrap&&req.body.value.enabled){const action=req.body.value.action,permission=['ban','softban'].includes(action)?P.BanMembers:action==='kick'?P.KickMembers:['timeout','warn'].includes(action)?P.ModerateMembers:P.ManageMessages;if(!req.member.permissions.has(permission))throw new AppError('Discord permission for selected trap action required',403);}
    const result = await save(req.guild, req.params.module, req.body.value, req.body.revision, req.member.id);
    if (previous && previous.value.enabled !== result.value.enabled) await refreshInviteSnapshot(req.guild).catch(() => {});
    res.json(result);
    await logEvent(req.guild, 'dashboard_config_update', 'Dashboard configuration updated', null, req.member.id, { fields: { Module: req.params.module } }).catch(() => {});
  });
  r.get('/:guildId/operations/:id', async (req, res) => {
    const row = (await q('operation.get', [req.guild.id, req.params.id])).rows[0];
    if (!row) {
      throw new AppError('Operation not found', 404);
    }
    res.json(row);
  });
  r.post('/:guildId/operations/:id/retry', async (req, res) => {
    const result = await q('operation.retry', [req.guild.id, req.params.id]);
    if (!result.rowCount) {
      throw new AppError('Operation cannot be retried', 409);
    }
    res.json({ ok: true });
  });
  r.get('/:guildId/event-logs', async (req, res) =>
    res.json({
      items: await getDatabase()
        .collection('event_logs')
        .find({ guild_id: req.guild.id }, { projection: { _id: 0, expires: 0 } })
        .sort({ createdAt: -1 })
        .limit(500)
        .toArray()
    })
  );
  r.get('/:guildId/audit/cleanup', async(req,res)=>res.json(await countCleanup(req.guild,req.member.id,String(req.query.kind),Number(req.query.days),req.access.admin)));
  r.post('/:guildId/audit/cleanup', async(req,res)=>res.json(await cleanupLogs(req.guild,req.member.id,req.body,req.access.admin)));
  r.get('/:guildId/audit/retention',async(req,res)=>res.json(await readRetention(req.guild.id)));
  r.put('/:guildId/audit/retention',async(req,res)=>res.json(await saveRetention(req.guild,req.member.id,req.body.days,req.access.admin)));
  r.get('/:guildId/audit', async (req, res) =>
    res.json({ items: auditFeed((await q('audit.list', [req.guild.id])).rows,req.guild) })
  );
  r.get('/:guildId/tickets', async (req, res) =>
    res.json({
      items: [...(await list(req.guild.id, 'tickets')), ...(await panelTickets(req.guild.id))]
    })
  );
  r.post('/:guildId/tickets/:id/action', async (req, res) => {
    if (req.body.confirm !== true) throw new AppError('Explicit confirmation required');
    res.json(await dashboardTicketAction(req.guild, req.member, req.params.id, req.body.action, req.body.input ?? {}));
  });
  r.get('/:guildId/bans',async(req,res)=>res.json(await fetchBans(req.guild,req.member,req.query.after)));
  r.post('/:guildId/bans/:id/unban',async(req,res)=>res.json(await unbanFromDashboard(req.guild,req.member,req.params.id,req.body)));
  r.get('/:guildId/honeypot-status',async(req,res)=>res.json(await trapStatus(req.guild)));
  r.post('/:guildId/honeypot-status',async(req,res)=>{if(req.body.confirm!==true)throw new AppError('Explicit confirmation required');const result=await getConfig(req.guild.id,'honeypot');if(!result.value.singleTrap)throw new AppError('Publish single trap configuration first');if(result.value.enabled){const action=result.value.action,permission=['ban','softban'].includes(action)?P.BanMembers:action==='kick'?P.KickMembers:['timeout','warn'].includes(action)?P.ModerateMembers:P.ManageMessages;if(!req.member.permissions.has(permission))throw new AppError('Discord permission for selected trap action required',403);}res.json(await syncSingleTrap(req.guild,result));});
  r.get('/:guildId/cases/moderators',async(req,res)=>{const rows=await getDatabase().collection('cases').find({guild_id:req.guild.id},{projection:{actor:1}}).sort({id:-1}).limit(1000).toArray();res.json({items:[...new Set(rows.map(r=>r.actor).filter(x=>/^\d{17,22}$/.test(x)))].map(id=>({id,name:req.guild.members.cache.get(id)?.displayName??req.guild.client.users.cache.get(id)?.username??id}))});});
  r.get('/:guildId/cases',async(req,res)=>{
    let filter;try{filter=caseFilter(req.guild.id,req.query)}catch(e){throw new AppError(e.message)}
    const page=Math.max(0,Math.min(100000,Math.floor(Number(req.query.page)||0))),size=25,col=getDatabase().collection('cases');
    const asc=req.query.order==='asc'?1:-1,sort=req.query.sort==='case'?{id:asc}:{created_at:asc,id:asc};
    const [items,total]=await Promise.all([col.find(filter,{projection:{_id:0}}).sort(sort).skip(page*size).limit(size).toArray(),col.countDocuments(filter)]);
    const name=id=>req.guild.members.cache.get(id)?.displayName??req.guild.client.users.cache.get(id)?.username??null;
    res.json({items:items.map(r=>({...r,targetName:name(r.target),actorName:name(r.actor)})),total,page,size});
  });
  r.get('/:guildId/cases/:id/material', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new AppError('Invalid case');
    }
    res.json({ items: await caseMaterials(req.guild.id, id) });
  });
  r.get('/:guildId/evidence/:id', async (req, res) => {
    const r = await evidenceFile(req.guild.id, req.params.id);
    if (!r) {
      throw new AppError('Evidence not found', 404);
    }
    res.set('Cache-Control', 'no-store');
    res.set('Content-Disposition', 'attachment; filename="evidence-' + r.id + '.bin"');
    res.type('application/octet-stream').send(Buffer.from(r.data.buffer ?? r.data));
  });
  r.post('/:guildId/ticket-panels/:id/publish', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Explicit confirmation required');
    }
    res.json(await publishTicketPanel(req.guild, req.params.id, req.member.id));
  });
  r.post('/:guildId/role-panels/:id/publish', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Explicit confirmation required');
    }
    await resources(req.guild);
    res.json(await publishPanel(req.guild, req.params.id, req.member.id));
  });
  r.get('/:guildId/reviews/:kind', async (req, res) => {
    if (!['reports', 'appeals'].includes(req.params.kind)) {
      throw new AppError('Unknown review collection');
    }
    res.json({ items: await list(req.guild.id, req.params.kind) });
  });
  r.post('/:guildId/reviews/:kind/:id', async (req, res) =>
    res.json(
      await review(
        req.guild,
        req.params.kind,
        req.params.id,
        req.member.id,
        req.body.status,
        req.body.reason,
        req.body.revision
      )
    )
  );
  r.get('/:guildId/raid-status',async(req,res)=>res.json(await raidStatus(req.guild)));
  r.post('/:guildId/raid-action',async(req,res)=>{
    if(req.body.confirm!==true||!['end','false','pause','verify','kick'].includes(req.body.action))throw new AppError('Confirm a supported raid response');
    res.json({result:await raidAction(req.guild,req.body.id,req.member.id,req.body.action)});
  });
  r.get('/:guildId/lockdown-state',async(req,res)=>res.json(await lockdownStatus(req.guild)));
  r.post('/:guildId/lockdown-action',async(req,res)=>{
    if(req.body.confirm!==true)throw new AppError('Explicit lockdown confirmation required');
    res.json({results:await manageLockdown(req.guild,req.member.id,req.body.mode,req.body.action,req.body.channel||null)});
  });
  r.post('/:guildId/lockdown-settlement',async(req,res)=>{
    if(req.body.action!=='preview'&&req.body.confirm!==true)throw new AppError('Explicit permission change confirmation required');
    res.json(await settleRoles(req.guild,req.member.id,req.body.action,req.body.token,req.body.selected));
  });
  r.get('/:guildId/quarantine', async (req, res) =>
    res.json({ items: await list(req.guild.id, 'quarantine') })
  );
  r.post('/:guildId/quarantine/:id/release', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Explicit confirmation required');
    }
    res.json(await releaseQuarantine(req.guild, req.params.id, req.member.id));
  });
  r.get('/:guildId/backups/resources',async(req,res)=>res.json(await backupInventory(req.guild,req.member.id)));
  r.post('/:guildId/backups',async(req,res)=>{
    if(req.body.confirm!==true)throw new AppError('Explicit confirmation required');
    res.status(201).json(await createDesignBackup(req.guild,req.member.id,req.body.selected,req.body.name));
  });
  r.get('/:guildId/backups/:id/preview-design',async(req,res)=>res.json(await previewDesign(req.guild,req.params.id,req.member.id)));
  r.post('/:guildId/backups/:id/restore-design',async(req,res)=>{
    if(req.body.confirm!==true)throw new AppError('Explicit confirmation required');
    res.json(await restoreDesign(req.guild,req.params.id,req.member.id,req.body.selected,req.body.previewToken));
  });
  r.get('/:guildId/backups', async (req, res) =>
    res.json({ items: (await q('record.backups.list', [req.guild.id])).rows })
  );
  r.get('/:guildId/backups/:id/preview', async (req, res) =>
    res.json(await backupDiff(req.guild, req.params.id, req.member.id))
  );
  r.post('/:guildId/backups/:id/restore-names', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Explicit confirmation required');
    }
    res.json(await restoreNames(req.guild, req.params.id, req.member.id, req.body.selected));
  });
  r.get('/:guildId/leaderboard', async (req,res)=>{
    const kind=String(req.query.period??'all'),page=Math.max(0,Math.min(100000,Number.parseInt(req.query.page,10)||0)),size=20;
    if(!['all','weekly','monthly','voice'].includes(kind))throw new AppError('Unknown ranking period');
    const db=getDatabase(),filter={guild_id:req.guild.id,...(['weekly','monthly'].includes(kind)?{kind,period:rankingPeriod(kind,new Date())}:{})};
    const col=db.collection(kind==='voice'?'voice_xp_accounts':kind==='all'?'xp_accounts':'xp_periods');
    const total=await col.countDocuments(filter),pages=Math.max(1,Math.ceil(total/size)),current=Math.min(page,pages-1);
    const rows=await col.find(filter,{projection:{user_id:1,xp:1,_id:0}}).sort({xp:-1,user_id:1}).skip(current*size).limit(size).toArray();
    res.json({items:rows.map((r,i)=>{const m=req.guild.members.cache.get(r.user_id),u=m?.user??req.guild.client?.users?.cache?.get(r.user_id);return {...r,rank:current*size+i+1,level:Math.floor(Math.sqrt(Number(r.xp||0)/100)),name:m?.displayName??u?.globalName??u?.username??('Member '+r.user_id.slice(-6)),avatar:u?.displayAvatarURL?.({size:64})??null}}),total,pages,page:current});
  });
  r.get('/:guildId/commands', async (req, res) => {
    const configs = (await q('record.command_settings.list', [req.guild.id])).rows;
    const settings=await config(req.guild.id,'settings');
    res.json({
      prefix:settings.prefix,
      items: dashboardCommandPaths([...client.nexusCommands.values()]).map((c) => ({
        ...c,
        locked: protectedCommand(c.name),
        registered: client.nexusRegistered ?? false,
        settings: {
          enabled: true,
          cooldown: null,
          channel: '',
          allowRole: '',
          denyRole: '',
          ...configs.find((x) => x.id === c.name)?.data
        }
      }))
    });
  });
  r.get('/:guildId/commands/policies',async(req,res)=>res.json({policies:await commandPolicies(req.guild.id),authorized:!!commandGrant(req),canAuthorize:canManageNative(req),guildId:req.guild.id}));
  r.put('/:guildId/commands/policies',async(req,res)=>{
    const {mode,scope,target='',policy,native=false}=req.body,paths=dashboardCommandPaths([...client.nexusCommands.values()]);
    if(!['prefix','slash'].includes(mode)||!['global','category','command'].includes(scope)||typeof target!=='string'||scope==='global'&&target||scope==='category'&&!paths.some(c=>(c.category||'Other')===target)||scope==='command'&&(!paths.some(c=>c.name===target)||protectedCommand(target)))throw new AppError('Invalid command policy scope');
    const validated=validateCommandPolicy(req.guild,policy);
    if(native===true){if(mode!=='slash')throw new AppError('Native permissions are slash-only');await syncCommandPermissions(req,client,scope,target,validated);}
    const value=await saveCommandPolicy(req.guild,policyId(mode,scope,target),validated,req.member.id);
    res.json({value,authorized:!!commandGrant(req)});
  });
  r.put('/:guildId/commands/:name', async (req, res) => {
    const name = req.params.name,
      d = req.body;
    if (
      !dashboardCommandPaths([...client.nexusCommands.values()]).some((c) => c.name === name) ||
      protectedCommand(name) ||
      typeof d.enabled !== 'boolean' ||
      !(
        d.cooldown === null ||
        (Number.isSafeInteger(d.cooldown) && d.cooldown >= 0 && d.cooldown <= 3600)
      ) ||
      typeof d.channel !== 'string' ||
      (d.channel && !req.guild.channels.cache.has(d.channel)) ||
      ['allowRole', 'denyRole'].some(
        (k) => typeof d[k] !== 'string' || (d[k] && !req.guild.roles.cache.has(d[k]))
      )
    ) {
      throw new AppError('Invalid command setting');
    }
    await q('record.command_settings.upsert', [
      req.guild.id,
      name,
      JSON.stringify({
        enabled: d.enabled,
        cooldown: d.cooldown,
        channel: d.channel,
        allowRole: d.allowRole,
        denyRole: d.denyRole
      }),
      req.member.id
    ]);
    await audit(req.guild.id, req.member.id, 'command.settings', { name });
    res.json({ ok: true });
  });
  const feedSearchTimes=new Map();
  r.get('/:guildId/social-feeds/youtube/diagnostics', async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    res.json(youtubeDiagnosticSnapshot());
  });
  r.get('/:guildId/social-feeds/:platform/search', async(req,res)=>{
    const key=req.guild.id+':'+req.member.id,now=Date.now();
    if((feedSearchTimes.get(key)??0)>now-1500)throw new AppError('Please wait before searching again',429);
    feedSearchTimes.set(key,now);if(feedSearchTimes.size>3000)feedSearchTimes.delete(feedSearchTimes.keys().next().value);
    const query=String(req.query.q??'').trim();if(!query||query.length>100)throw new AppError('Enter a source name (1–100 characters)');
    // A provider operation must not keep the hosting gateway request open.
    // Polling returns HTTP 200 envelopes with running/complete and error details.
    if(req.params.platform==='youtube')return res.json(youtubeSearchSnapshot(query));
    try{res.json({items:await searchSocial(req.params.platform,String(req.query.provider??'apple'),query)})}
    catch(e){if(e instanceof AppError)throw e;throw new AppError('Provider search unavailable; check credentials, API access and rate limits',502)}
  });
  const feedRows=async req=>(await list(req.guild.id,'feed_subscriptions')).filter(x=>x.data.platform===req.params.platform);
  r.get('/:guildId/social-feeds/:platform',async(req,res)=>{
    const rows=await feedRows(req),master=(await config(req.guild.id,'subscriptions')).enabled;
    const states=await getDatabase().collection('feed_subscription_status').find({guild_id:req.guild.id}).toArray(),byId=new Map(states.map(x=>[x.id,x]));
    res.json({items:rows.map(r=>({...r,data:{...normalizeFeed(r.data),enabled:r.data.enabled!==false&&(r.data.version===2||master)},status:byId.get(r.id)?.status??'',error:byId.get(r.id)?.error??''}))});
  });
  r.post('/:guildId/social-feeds/:platform',async(req,res)=>{await resources(req.guild);res.json(await writeRecord(req.guild,'feed_subscriptions',{...req.body.data,platform:req.params.platform,version:2},req.member.id))});
  r.put('/:guildId/social-feeds/:platform/:id',async(req,res)=>{
    if(!(await feedRows(req)).some(x=>x.id===req.params.id))throw new AppError('Feed panel not found',404);
    await resources(req.guild);res.json(await writeRecord(req.guild,'feed_subscriptions',{...req.body.data,platform:req.params.platform,version:2},req.member.id,req.params.id,req.body.revision));
  });
  r.delete('/:guildId/social-feeds/:platform/:id',async(req,res)=>{
    if(!(await feedRows(req)).some(x=>x.id===req.params.id))throw new AppError('Feed panel not found',404);
    await deleteRecord(req.guild.id,'feed_subscriptions',req.params.id,req.member.id,Number(req.query.revision));
    await getDatabase().collection('feed_subscription_status').deleteOne({guild_id:req.guild.id,id:req.params.id});res.json({ok:true});
  });
  r.get('/:guildId/collections/:kind', async (req, res) => {
    if (!Object.hasOwn(collections, req.params.kind)) {
      throw new AppError('Unknown collection', 404);
    }
    const items = await list(req.guild.id, req.params.kind);
    if(req.params.kind==='builder_messages'){
      const published=await list(req.guild.id,'builder_publications');
      const latest=new Map();for(const row of published){if(!latest.has(row.data.builderId))latest.set(row.data.builderId,row.data)}
      return res.json({items:items.map(row=>({...row,publication:latest.get(row.id)??null}))});
    }
    if (req.params.kind === 'role_panels') {
      const deployments = await getDatabase()
        .collection('records')
        .find({
          guild_id: req.guild.id,
          kind: 'role_panel_deployment'
        })
        .toArray();
      const byId = new Map(deployments.map((row) => [row.id, row.data]));
      return res.json({
        items: items.map((row) => ({ ...row, deployment: byId.get(row.id) ?? null }))
      });
    }
    res.json({ items });
  });
  const saveRolePanel = async req => {
    const g=req.guild, id=req.params.id, actor=req.member.id;
    const data=validateRecord(g,'role_panels',req.body.data);
    return saveAndPublishPanel(g,id,data,actor,req.body.revision,
      ()=>writeRecord(g,'role_panels',data,actor,id,req.body.revision),
      async()=>{const settings=await getConfig(g.id,'reaction_roles');
        if(!settings.value.enabled)await save(g,'reaction_roles',{...settings.value,enabled:true},settings.revision,actor);
      });
  };
  r.post('/:guildId/collections/:kind', async (req, res) => {
    if(req.params.kind==='forms'&&req.body.data?.type==='appeal'&&!req.member.permissions.has(P.BanMembers))throw new AppError('Ban Members permission required to configure appeals',403);
    await resources(req.guild);
    if(req.params.kind==='role_panels')return res.json(await saveRolePanel(req));
    res.json(await writeRecord(req.guild, req.params.kind, req.body.data, req.member.id));
  });
  r.put('/:guildId/collections/:kind/:id', async (req, res) => {
    if(req.params.kind==='forms'){const old=(await list(req.guild.id,'forms')).find(r=>r.id===req.params.id);if((old?.data.type==='appeal'||req.body.data?.type==='appeal')&&!req.member.permissions.has(P.BanMembers))throw new AppError('Ban Members permission required to configure appeals',403);if(old?.data.questions&&old.data.type!==req.body.data?.type)throw new AppError('Create a separate panel to change the form type',409);}
    await resources(req.guild);
    if(req.params.kind==='role_panels')return res.json(await saveRolePanel(req));
    res.json(
      await writeRecord(
        req.guild,
        req.params.kind,
        req.body.data,
        req.member.id,
        req.params.id,
        req.body.revision
      )
    );
  });
  r.delete('/:guildId/collections/:kind/:id', async (req, res) => {
    if(req.params.kind==='forms'&&(await list(req.guild.id,'forms')).find(x=>x.id===req.params.id)?.data.type==='appeal'&&!req.member.permissions.has(P.BanMembers))throw new AppError('Ban Members permission required',403);
    if (!Object.hasOwn(collections, req.params.kind)) {
      throw new AppError('Unknown collection');
    }
    await deleteRecord(
      req.guild.id,
      req.params.kind,
      req.params.id,
      req.member.id,
      Number(req.query.revision)
    );
    res.json({ ok: true });
  });
  // Publishing uses a saved, guild-scoped revision; publication metadata cannot be forged through collection writes.
  const publishing=new Set();
  r.post('/:guildId/messages/:id/publish',async(req,res)=>{
    if(req.body.confirm!==true)throw new AppError('Explicit confirmation required');
    const key=req.guild.id+':'+req.params.id;
    if(publishing.has(key))throw new AppError('Publication already in progress',409);
    publishing.add(key);
    try{
      const row=(await q('record.get',[req.guild.id,'builder_messages',req.params.id])).rows[0];
      if(!row||row.revision!==req.body.revision)throw new AppError('Save the latest message first',409);
      const d=row.data;const preview=validateTemplate(d.message);
      if(!d.channel)throw new AppError('Choose a destination');
      const destination=await req.guild.channels.fetch(d.channel);
      if(!destination?.isSendable()||!destination.permissionsFor(req.member)?.has(P.ViewChannel|P.SendMessages))throw new AppError('Destination unavailable',403);
      if(d.delivery!=='bot'&&builderInteractive(preview.components??[]))throw new AppError('Interactive action rows require Nexus bot delivery');
      if(d.message.allowedMentions){const mass=!!destination.permissionsFor(req.member)?.has(P.MentionEveryone)&&!!destination.permissionsFor(req.guild.members.me)?.has(P.MentionEveryone);builderMentions(d.message.allowedMentions,{mass});}
      let publication;
      if(d.sendMode==='schedule'){
        const time=localToUtc(d.local,d.timezone).toISOString();
        const scheduled=await writeRecord(req.guild,'schedules',{name:d.name,channel:d.channel,message:d.message,delivery:d.delivery,webhookName:d.webhookName,webhookAvatar:d.webhookAvatar,webhookUrl:d.webhookUrl??'',time,timezone:d.timezone,repeat:d.repeat},req.member.id);
        publication={status:'scheduled',scheduleId:scheduled.id,channel:d.channel};
      }else{
        if(d.sendMode==='reply'&&(!d.replyTo||d.delivery!=='bot'))throw new AppError('Choose bot delivery and a reply message ID');
        const sent=await deliver(req.guild,{...d,replyTo:d.sendMode==='reply'?d.replyTo:''},req.member.user,{},req.member);
        publication={status:'published',messageId:sent.id,channel:d.channel};
      }
      publication={...publication,builderId:row.id,revision:row.revision};
      // Do not invite retries if Discord already accepted the delivery but logging failed.
      let warning;try{await q('record.create',[req.guild.id,'builder_publications',randomUUID(),JSON.stringify(publication),req.member.id]);await audit(req.guild.id,req.member.id,'message.publish',publication)}catch{warning='Delivery succeeded, but its publication record could not be saved. Do not retry automatically.'}
      res.json({publication,warning});
    }finally{publishing.delete(key)}
  });
  r.post('/:guildId/messages/send', async (req, res) => {
    if (req.body.confirm !== true) {
      throw new AppError('Explicit confirmation required');
    }
    const message = await deliver(req.guild, req.body, req.member.user, {}, req.member);
    await audit(req.guild.id, req.member.id, 'message.send', {
      channel: req.body.channel,
      message: message.id
    });
    res.json({ id: message.id });
  });
  r.post('/:guildId/schedule/time', async (req, res) =>
    res.json({ time: localToUtc(req.body.local, req.body.timezone).toISOString() })
  );
  r.get('/:guildId/schedule/jobs', async (req, res) =>
    res.json({
      items: await getDatabase()
        .collection('jobs')
        .find({ guild_id: req.guild.id, kind: 'message' }, { projection: { _id: 0 } })
        .sort({ due_at: -1 })
        .limit(100)
        .toArray()
    })
  );
  r.get('/:guildId/schedule/history', async (req, res) =>
    res.json({ items: await list(req.guild.id, 'delivery_history') })
  );
  r.post('/:guildId/schedule/:id/:action', async (req, res) => {
    const col = getDatabase().collection('jobs'),
      filter = { guild_id: req.guild.id, id: req.params.id, kind: 'message' },
      row = await col.findOne(filter);
    if (!row) {
      throw new AppError('Schedule not found', 404);
    }
    const act = req.params.action;
    let update;
    if (act === 'pause' && row.status === 'pending') {
      update = { status: 'paused' };
    } else if (act === 'resume' && row.status === 'paused') {
      if (!(await q('record.get', [req.guild.id, 'schedules', row.id])).rows[0]) {
        throw new AppError('Schedule configuration deleted', 404);
      }
      const due =
        row.due_at > new Date()
          ? row.due_at
          : nextZonedOccurrence(row.data.time, row.data.repeat, row.data.timezone ?? 'UTC');
      if (!due) {
        throw new AppError('Past one-time schedule; edit or duplicate');
      }
      update = { status: 'pending', due_at: due };
    } else if (act === 'cancel' && ['pending', 'paused'].includes(row.status)) {
      update = { status: 'cancelled' };
    } else {
      throw new AppError('Invalid schedule state transition', 409);
    }
    const r = await col.updateOne({ ...filter, status: row.status }, { $set: update });
    if (!r.modifiedCount) {
      throw new AppError('Schedule changed', 409);
    }
    await audit(req.guild.id, req.member.id, 'schedule.' + act, { id: row.id });
    res.json({ ok: true });
  });
  r.use('/:guildId/economy', economyRoutes);
  return r;
}
