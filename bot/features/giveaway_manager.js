import {builderInteractive} from '../global_addons/builder_actions.js';
import {countTicketComponents} from '../../shared/ticket_panel_settings.js';
import { systemTemplate } from '../global_addons/response_style.js';
import { systemEdit } from '../global_addons/response_style.js';
import { q, sqlTx, getDatabase, audit, tx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { validateTemplate } from '../global_addons/embed_renderer.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { AppError } from '../global_addons/error_logger.js';
import { randomInt, randomUUID } from 'node:crypto';
import { levelOf } from '../commands/leveling_cmds.js';
import { logEvent } from './automod_logs_feature.js';
import { queueActions } from './action_rules.js';
import { panelEmoji } from './role_panels.js';

export function weightedWinners(entries, weights, n, rand = randomInt) {
  const pool = [...new Set(entries)],
    out = [];
  while (pool.length && out.length < n) {
    const total = pool.reduce((s, u) => s + Math.max(1, Math.min(10, weights?.[u] ?? 1)), 0);
    let pick = rand(total),
      index = 0;
    while (
      index < pool.length - 1 &&
      (pick -= Math.max(1, Math.min(10, weights?.[pool[index]] ?? 1))) >= 0
    ) {
      index++;
    }
    out.push(pool.splice(index, 1)[0]);
  }
  return out;
}

export function validateGiveaway(g, d) {
  const int = (k, a, b) => {
    if (!Number.isSafeInteger(d[k]) || d[k] < a || d[k] > b) {
      throw new AppError('Invalid ' + k);
    }
  };
  if (
    typeof d.prize !== 'string' ||
    !d.prize.trim() ||
    d.prize.length > 200 ||
    typeof d.description !== 'string' ||
    d.description.length > 1000 ||
    ![0, 5].includes(g.channels.cache.get(d.channel)?.type)
  ) {
    throw new AppError('Choose prize and destination');
  }
  int('minutes', 1, 43200);
  int('winners', 1, 20);
  int('minAccountAge', 0, 3650);
  int('minMembership', 0, 3650);
  int('minLevel', 0, 1000);
  int('minMessages', 0, 100000);
  int('bonusWeight', 1, 10);
  for (const k of ['requiredRoles', 'restrictedRoles', 'bonusRoles']) {
    if (
      !Array.isArray(d[k]) ||
      d[k].length > 20 ||
      new Set(d[k]).size !== d[k].length ||
      d[k].some((x) => !g.roles.cache.has(x))
    ) {
      throw new AppError('Invalid ' + k);
    }
  }
  if (
    typeof d.winnerDM !== 'boolean' ||
    typeof d.entryLabel !== 'string' ||
    !d.entryLabel ||
    d.entryLabel.length > 80 ||
    typeof d.emoji !== 'string' ||
    d.emoji.length > 100
  ) {
    throw new AppError('Invalid button or notification');
  }
  const payload=validateTemplate(d.message);
  if(builderInteractive(payload.components??[])||(payload.flags===32768?countTicketComponents(payload.components??[])+2>40:(payload.components??[]).length>=5))throw new AppError('Leave room for the managed entry button');
  if(d.entryStyle&&!['primary','secondary','success','danger'].includes(d.entryStyle))throw new AppError('Invalid entry style');
  const announcement=validateTemplate(d.announcement);
  if(builderInteractive(announcement.components??[]))throw new AppError('Winner announcement cannot have interactive actions');
  return true;
}

const defaults = {
  description: '',
  requiredRoles: [],
  restrictedRoles: [],
  bonusRoles: [],
  bonusWeight: 2,
  minAccountAge: 0,
  minMembership: 0,
  minLevel: 0,
  minMessages: 0,
  winnerDM: false,
  entryLabel: 'Enter giveaway',
  emoji: '🎉',
  message: systemTemplate('**{prize}**\nEnds {ends_at}', '✦ Giveaway'),
  announcement: systemTemplate('**{prize}**\nWinners: {winners}', '✦ Giveaway ended')
};

export async function startManagedGiveaway(g, input, actor) {
  if (!input.panelId && !(await config(g.id, 'giveaways')).enabled) {
    throw new AppError('Enable Giveaways first');
  }
  const d = { ...defaults, ...input };
  validateGiveaway(g, d);
  const id = randomUUID(),
    start = d.start ? new Date(d.start) : new Date();
  if (!Number.isFinite(+start) || start > Date.now() + 365 * 86400000) {
    throw new AppError('Invalid start date');
  }
  const record = {
    ...d,
    entryMessage: d.message,
    message: null,
    entries: [],
    weights: {},
    status: 'scheduled',
    end: d.absoluteEnd??(+start + d.minutes * 60000),
    actor
  };
  await sqlTx(async (db, session) => {
    if(d.panelId){await db.collection('guilds').updateOne({id:g.id},{$inc:{transaction_version:1}},{session});if(await db.collection('records').findOne({guild_id:g.id,kind:'giveaways','data.panelId':d.panelId,'data.panelRevision':d.panelRevision},{session}))throw new AppError('This revision is already launched. Duplicate the panel for another run',409);}
    await db.collection('records').insertOne(
      {
        guild_id: g.id,
        kind: 'giveaways',
        id,
        data: record,
        actor,
        revision: 1,
        created_at: new Date(),
        updated_at: new Date()
      },
      { session }
    );
    await db.collection('jobs').insertOne(
      {
        id: 'giveaway-start:' + id,
        guild_id: g.id,
        kind: 'giveaway_start',
        due_at: start,
        status: 'pending',
        error: null,
        data: { id }
      },
      { session }
    );
  });
  return { id };
}

export async function publishManagedGiveaway(g, id) {
  const col = getDatabase().collection('records'),
    filter = { guild_id: g.id, kind: 'giveaways', id },
    r = await col.findOne(filter);
  if (!r || r.data.status !== 'scheduled') {
    return;
  }
  const d = r.data;
  if (!d.panelId && !(await config(g.id, 'giveaways')).enabled) {
    throw new AppError('Giveaways disabled');
  }
  const ch = await g.channels.fetch(d.channel);
  if (!ch?.isSendable()) {
    throw new AppError('Giveaway channel unavailable');
  }
  const end = d.absoluteEnd??(Date.now() + d.minutes * 60000);
  if(end<=Date.now()){await col.updateOne(filter,{$set:{'data.status':'expired'}});return;}
  const payload = await renderGuildMessage(
    d.entryMessage,
    context(g, null, ch, {
      prize: d.prize,
      ends_at: '<t:' + Math.floor(end / 1000) + ':F>',
      ends_relative:'<t:'+Math.floor(end/1000)+':R>',host:d.actor?'<@'+d.actor+'>':'NEXUS',
      winners: String(d.winners)
    })
  );
  if(builderInteractive(payload.components??[])||(payload.flags===32768?countTicketComponents(payload.components??[])+2>40:(payload.components??[]).length>=5))throw new AppError('Leave room for the entry button');
  const msg = await ch.send({
    ...payload,
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: ({primary:1,secondary:2,success:3,danger:4})[d.entryStyle]??1,
            label: d.entryLabel,
            custom_id: 'nx:giveaway:' + id,
            ...(d.emoji ? { emoji: panelEmoji(d.emoji, g) } : {})
          }
        ]
      },
      ...(payload.components ?? [])
    ]
  });
  await sqlTx(async (db, session) => {
    const r = await db
      .collection('records')
      .updateOne(
        { ...filter, 'data.status': 'scheduled' },
        { $set: { 'data.status': 'active', 'data.message': msg.id, 'data.end': end } },
        { session }
      );
    if (!r.modifiedCount) {
      throw new AppError('Giveaway changed');
    }
    await db.collection('jobs').insertOne(
      {
        id,
        guild_id: g.id,
        kind: 'giveaway',
        due_at: new Date(end),
        status: 'pending',
        data: { id },
        error: null
      },
      { session }
    );
  });
  await logEvent(g, 'giveaway_start', 'Giveaway started: ' + d.prize, ch.id).catch(() => {});
  await queueActions(g, 'giveaway_start', null, { channel: d.channel, prize: d.prize }, id).catch(
    () => {}
  );
}

export async function eligibility(g, m, d) {
  if (
    m.user.bot ||
    (d.requiredRole && !m.roles.cache.has(d.requiredRole)) ||
    (d.panelId ? d.requiredRoles?.length>0&&!d.requiredRoles.some(x=>m.roles.cache.has(x)) : d.requiredRoles?.some((x) => !m.roles.cache.has(x))) ||
    d.restrictedRoles?.some((x) => m.roles.cache.has(x)) ||
    Date.now() - m.user.createdTimestamp < (d.minAccountAge ?? 0) * 86400000 ||
    Date.now() - (m.joinedTimestamp ?? Date.now()) < (d.minMembership ?? 0) * 86400000
  ) {
    return false;
  }
  if (d.minLevel && levelOf((await q('xp.get', [g.id, m.id])).rows[0]?.xp ?? 0) < d.minLevel) {
    return false;
  }
  if (d.minMessages) {
    const rows = await getDatabase()
      .collection('activity_metrics')
      .aggregate([
        { $match: { guild_id: g.id, user: m.id, kind: 'messages' } },
        { $group: { _id: null, count: { $sum: '$value' } } }
      ])
      .toArray();
    if ((rows[0]?.count ?? 0) < d.minMessages) {
      return false;
    }
  }
  return true;
}

export async function manageGiveaway(g, id, act, actor) {
  const filter = { guild_id: g.id, kind: 'giveaways', id },
    col = getDatabase().collection('records'),
    r = await col.findOne(filter);
  if (!r) {
    throw new AppError('Giveaway not found', 404);
  }
  const d = r.data,
    status = d.status ?? (d.result ? 'ended' : 'active');
  if (act === 'reroll' && status === 'ended') {
    const updated = await tx(async (query) => {
      const row = (await query('record.giveaways.get', [g.id, id])).rows[0],
        v = row.data,
        previous = new Set([...(v.previousWinners ?? []), ...(v.result ?? [])]);
      const pool = v.entries.filter((x) => !previous.has(x));
      if (!pool.length) {
        throw new AppError('No unused entrants');
      }
      v.previousWinners = [...previous];
      v.result = weightedWinners(pool, v.weights, v.winners);
      await query('record.giveaways.update', [g.id, id, JSON.stringify(v)]);
      await audit(g.id, actor, 'giveaway.reroll', { id, winners: v.result }, query);
      return v;
    });
    const ch = await g.channels.fetch(updated.channel),
      msg = await ch.messages.fetch(updated.message);
    if(msg.flags.has(32768))await msg.edit({components:[{type:10,content:'Giveaway rerolled: '+updated.prize+'\nWinners: '+updated.result.map(x=>'<@'+x+'>').join(', ')}],allowedMentions:{parse:[]}});else await msg.edit(
      systemEdit(
        {
          content:
            'Giveaway rerolled: ' +
            updated.prize +
            '\nWinners: ' +
            updated.result.map((x) => '<@' + x + '>').join(', '),
          embeds: [],
          components: [],
          allowedMentions: { parse: [] }
        },
        { tone: 'celebration' }
      )
    );
    return { ok: true };
  }
  let next, jobStatus, due;
  if (act === 'pause' && status === 'active') {
    next = { status: 'paused', remaining: Math.max(1000, d.end - Date.now()) };
    jobStatus = 'paused';
  } else if (act === 'resume' && status === 'paused') {
    due = new Date(Date.now() + d.remaining);
    next = { status: 'active', end: +due };
    jobStatus = 'pending';
  } else if (act === 'end' && ['active', 'paused'].includes(status)) {
    due = new Date();
    next = { status: 'active', end: +due };
    jobStatus = 'pending';
  } else if (act === 'cancel' && ['active', 'paused', 'scheduled'].includes(status)) {
    next = { status: 'cancelled', end: Date.now() };
    jobStatus = 'cancelled';
  } else {
    throw new AppError('Invalid giveaway state', 409);
  }
  await sqlTx(async (db, session) => {
    const jobId = status === 'scheduled' ? 'giveaway-start:' + id : id,
      old = await db.collection('jobs').findOne({ id: jobId, guild_id: g.id }, { session });
    if (!old || !['pending', 'paused'].includes(old.status)) {
      throw new AppError('Giveaway is already executing', 409);
    }
    await db
      .collection('jobs')
      .updateOne(
        { id: jobId, status: old.status },
        { $set: { status: jobStatus, ...(due ? { due_at: due } : {}) } },
        { session }
      );
    const update = Object.fromEntries(Object.entries(next).map(([k, v]) => ['data.' + k, v]));
    await db.collection('records').updateOne(filter, { $set: update }, { session });
  });
  if (d.message && typeof d.message === 'string') {
    const ch = await g.channels.fetch(d.channel),
      msg = await ch?.messages.fetch(d.message).catch(() => null);
    if (msg) {
      if(msg.flags.has(32768)){if(act!=='end')await msg.edit({components:[{type:10,content:'🎉 '+d.prize+' · '+(act==='resume'?'ends <t:'+Math.floor(+due/1000)+':R>':act==='pause'?'Paused':'Cancelled')},...(act==='resume'?[{type:1,components:[{type:2,style:({primary:1,secondary:2,success:3,danger:4})[d.entryStyle]??1,label:d.entryLabel,custom_id:'nx:giveaway:'+id,...(d.emoji?{emoji:panelEmoji(d.emoji,g)}:{})}]}]:[])],allowedMentions:{parse:[]}});}else if (act === 'resume') {
        await msg.edit(
          systemEdit(
            {
              content: '🎉 ' + d.prize + ' · ends <t:' + Math.floor(+due / 1000) + ':R>',
              components: [
                {
                  type: 1,
                  components: [
                    {
                      type: 2,
                      style: 1,
                      label: d.entryLabel ?? 'Enter',
                      custom_id: 'nx:giveaway:' + id
                    }
                  ]
                }
              ]
            },
            { tone: 'celebration' }
          )
        );
      } else if (act !== 'end') {
        await msg.edit(
          systemEdit(
            { content: 'Giveaway ' + act + 'd: ' + d.prize, components: [] },
            { tone: 'celebration' }
          )
        );
      }
    }
  }
  await audit(g.id, actor, 'giveaway.' + act, { id });
  return { ok: true };
}
