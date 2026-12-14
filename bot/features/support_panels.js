import { systemResponse, systemTemplate } from '../global_addons/response_style.js';
import { panelEmoji } from './role_panels.js';
import { logEvent } from './automod_logs_feature.js';
import { queueActions } from './action_rules.js';
import { randomUUID } from 'node:crypto';
import { getDatabase, sqlTx, q, audit } from '../global_addons/db.js';
import {ticketDefaults,ticketButtonDefaults,countTicketComponents} from '../../shared/ticket_panel_settings.js';
import {builderInteractive} from '../global_addons/builder_actions.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context, parse } from '../global_addons/variable_parser.js';
import { requireThat, reply, text, num } from '../commands/common.js';
import { PermissionFlagsBits as P, ChannelType } from 'discord.js';

const col = () => getDatabase().collection('support_tickets');

const style = { primary: 1, secondary: 2, success: 3, danger: 4 };

const options = d => ticketDefaults(d);
const ticketContext=(g,u,ch,r={})=>context(g,u,ch,{'ticket.id':r.id??'', 'ticket.number':r.number??'', 'ticket.opener':r.opener??'', 'ticket.closer':r.closedBy?'<@'+r.closedBy+'>':'', 'ticket.closer_id':r.closedBy??'', 'ticket.reason':r.closeReason??'', 'panel.name':r.name??r.policy?.name??'',number:r.number??''});
function managedRows(payload,rows){if(builderInteractive(payload.components??[]))throw Error('Use managed ticket controls');const components=[...(payload.components??[]),...rows];requireThat((payload.flags===32768?countTicketComponents(components):components.length)<=(payload.flags===32768?40:5),'Too many components');return {...payload,components};}
function controlRow(g,r,keys){const components=keys.filter(k=>(k!=='resolve'||r.policy?.buttons?.resolve?.enabled===true)&&r.policy?.buttons?.[k]?.enabled!==false&&(k!=='claim'||r.policy?.claiming!==false)).map(k=>{const b=r.policy?.buttons?.[k]??ticketButtonDefaults[k];return {type:2,style:style[b.style]??2,label:b.label,custom_id:'nx:ticketctl:'+r.id+':'+k,...(b.emoji?{emoji:panelEmoji(b.emoji,g)}:{})}});return components.length?[{type:1,components}]:[];}
async function ticketLog(g,r,event){const id=r.policy?.logChannel;if(!id)return;const ch=await g.channels.fetch(id).catch(()=>null);if(ch?.isSendable())await ch.send({content:'Ticket '+r.id+' · '+event,allowedMentions:{parse:[]}}).catch(()=>{});}
async function configuredMessage(g,ch,r,key,u=null,keys=[]){const message=r.policy?.[key]??ticketDefaults()[key];if(!message)return;return ch.send(managedRows(await renderGuildMessage(message,ticketContext(g,u,ch,r)),controlRow(g,r,keys)));}
const escapeHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]
  );

export function transcriptHTML(messages) {
  return (
    '<!doctype html><html><meta charset="utf-8"><title>Nexus ticket transcript</title>' +
    '<style>body{font:16px system-ui;background:#0f172a;color:#e2e8f0;' +
    'padding:24px}article{padding:10px;border-bottom:1px solid ' +
    '#334155}small{color:#94a3b8}p{white-space:pre-wrap;' +
    'overflow-wrap:anywhere}</style><h1>Ticket transcript</h1>' +
    messages
      .map(
        (m) =>
          '<article><b>' +
          escapeHtml(m.author.id) +
          '</b> <small>' +
          escapeHtml(m.createdAt.toISOString()) +
          '</small><p>' +
          escapeHtml(m.content) +
          '</p></article>'
      )
      .join('') +
    '</html>'
  );
}

async function transcriptFiles(ch, id) {
  const messages = [...(await ch.messages.fetch({ limit: 100 })).values()].reverse();
  return [
    {
      attachment: Buffer.from(
        messages
          .map((m) => m.createdAt.toISOString() + ' ' + m.author.id + ': ' + m.content)
          .join('\n')
      ),
      name: 'ticket-' + id + '.txt'
    },
    { attachment: Buffer.from(transcriptHTML(messages)), name: 'ticket-' + id + '.html' }
  ];
}

const access = { ViewChannel: true, SendMessages: true, ReadMessageHistory: true };

export async function publishTicketPanel(g, id, actor) {
  const row = (await q('record.get', [g.id, 'ticket_panels', id])).rows[0];
  requireThat(row,'Ticket panel missing');
  const d=options(row.data);
  requireThat(d.enabled,'Panel is disabled');
  const ch=await g.channels.fetch(d.channel);
  const member=await g.members.fetch(actor);
  requireThat(ch?.isSendable()&&ch.permissionsFor(member)?.has(P.SendMessages),'Invalid destination or permissions');
  const rows=d.panelRows.map((row,n)=>({type:1,components:row.type==='menu'?[{type:3,custom_id:'nx:ticketpanel:'+id+':'+n,placeholder:'Choose support category',options:row.items.map((b,j)=>({label:b.label,value:String(j),...(b.description?{description:b.description}:{}),...(b.emoji?{emoji:panelEmoji(b.emoji,g)}:{})}))}]:row.items.map((b,j)=>({type:2,style:style[b.style]??1,label:b.label,custom_id:'nx:ticketpanel:'+id+':'+n+'-'+j,...(b.emoji?{emoji:panelEmoji(b.emoji,g)}:{})}))}));
  for(const b of d.panelRows.flatMap(r=>r.items))if(b.target!=='current')requireThat((await q('record.get',[g.id,'ticket_panels',b.target])).rows[0],'Target panel missing');
  const payload=managedRows(await renderGuildMessage(d.message,ticketContext(g,null,ch,{name:d.name})),rows);
  const old = await getDatabase().collection('ticket_deployments').findOne({ guild_id: g.id, id });
  let msg;
  if (old?.channel === ch.id) {
    msg = await ch.messages.fetch(old.message).catch(() => null);
    if (msg?.author.id === g.client.user.id) {
      msg = await msg.edit(payload);
    } else {
      msg = null;
    }
  }
  if (!msg) {
    msg = await ch.send(payload);
  }
  await getDatabase()
    .collection('ticket_deployments')
    .updateOne(
      { guild_id: g.id, id },
      { $set: { channel: ch.id, message: msg.id, revision: row.revision } },
      { upsert: true }
    );
  await audit(g.id, actor, 'ticket.panel.publish', { id, message: msg.id });
  return { id: msg.id };
}

export async function ticketPanelInteraction(i) {
  const [,kind,sourceId,slot,sourceRev,targetRev]=i.customId.split(':');
  const source=(await q('record.get',[i.guildId,'ticket_panels',sourceId])).rows[0],deployment=await getDatabase().collection('ticket_deployments').findOne({guild_id:i.guildId,id:sourceId});
  requireThat(source&&deployment&&deployment.revision===source.revision&&(!i.message||deployment.message===i.message.id)&&deployment.channel===i.channelId,'Panel stale; staff must republish');
  const sourceSettings=options(source.data);
  const selected=kind==='ticketanswer'?slot:(i.isStringSelectMenu()?String(slot??0)+'-'+(i.values[0]==='open'?'0':i.values[0]):slot??'0-0');
  const [n,j]=selected.split('-').map(Number),button=sourceSettings.panelRows[n]?.items[j];
  requireThat(sourceSettings.enabled&&button,'Invalid panel option');
  const id=button.target==='current'?sourceId:button.target;
  const row=id===sourceId?source:(await q('record.get',[i.guildId,'ticket_panels',id])).rows[0];
  requireThat(row,'Target panel unavailable');
  const d=options(row.data);
  requireThat(d.enabled&&!d.blacklistRoles.some(x=>i.member.roles.cache.has(x)),'You cannot open tickets');
  if(kind==='ticketpanel'&&d.modalEnabled){
   await i.showModal({custom_id:'nx:ticketanswer:'+sourceId+':'+selected+':'+source.revision+':'+row.revision,title:d.modalTitle,components:[{label:d.question,required:true},...d.questions].map((q,n)=>({type:1,components:[{type:4,custom_id:n?'answer'+n:'answer',label:q.label,style:2,required:q.required,max_length:500}]}))});return;
  }
  if(kind==='ticketanswer')requireThat(d.modalEnabled&&String(source.revision)===sourceRev&&String(row.revision)===targetRev,'Panel changed; please reopen');
  await i.deferReply({flags:64});
  const g=i.guild,u=i.user.id,ticketId=randomUUID();
  const reservation = {
    guild_id: g.id,
    id: ticketId,
    opener: u,
    panel: id,
    staffRole: d.supportRole,
    staffRoles: [...new Set([d.supportRole, ...d.supportRoles].filter(Boolean))],
    policy:{...d,category:d.category||i.channel?.parentId||'',panelRows:undefined,message:undefined,questions:undefined},
    status: 'creating',
    participants: [],
    priority: 'normal',
    createdAt: new Date(),
    lastActivity: new Date(),
    answer: kind==='ticketanswer'?[
      { label: d.question, answer: i.fields.getTextInputValue('answer') },
      ...d.questions.map((q, n) => ({
        label: q.label,
        answer: i.fields.getTextInputValue('answer' + (n + 1))
      }))
    ]:[]
  };
  await sqlTx(async (db, session) => {
    await db
      .collection('guilds')
      .updateOne({ id: g.id }, { $inc: { support_serial: 1 } }, { session });
    const serial=await db.collection('guilds').findOne({id:g.id},{session});reservation.number=serial?.support_serial??Date.now();
    const n = await db.collection('support_tickets').countDocuments(
      {
        guild_id: g.id,
        opener: u,
        panel: id,
        status: {
          $in: ['creating', 'open', 'reopening', 'editing_participants', 'closing', 'needs_review']
        }
      },
      { session }
    );
    requireThat(n < d.maxOpen, 'Your open ticket limit was reached');
    await db.collection('support_tickets').insertOne(reservation, { session });
  });
  let ch;
  try {
    requireThat(reservation.staffRoles.every(id=>g.roles.cache.has(id)&&id!==g.id),'Support role missing');
    ch = await g.channels.create({
      name:
        (parse(d.ticketName, ticketContext(g,i.user,i.channel,reservation))
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-')
          .slice(0, 80) || 'ticket') +
        (d.ticketName.includes('{number}')||d.ticketName.includes('{ticket.number}')?'':'-'+ticketId.slice(0,5)),
      type: ChannelType.GuildText,
      parent: d.category||i.channel?.parentId||undefined,
      permissionOverwrites: [
        { id: g.id, deny: [P.ViewChannel] },
        { id: u, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
        { id: g.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
        ...reservation.staffRoles.map((id) => ({
          id,
          allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory]
        }))
      ]
    });
    await col().updateOne(
      { guild_id: g.id, id: ticketId, status: 'creating' },
      { $set: { channel: ch.id, status: 'open' } }
    );
    await configuredMessage(g,ch,reservation,'openingMessage',i.user,['claim','resolve','close','files']);
    if(d.mentionStaffOnOpen){
      const roles=reservation.staffRoles.filter(id=>id!==g.id&&g.roles.cache.has(id));
      if(roles.length)await ch.send({content:roles.map(id=>'<@&'+id+'>').join(' '),allowedMentions:{parse:[],roles}}).catch(()=>{});
    }
    await ticketLog(g,reservation,'opened');
    for (const a of reservation.answer) {
      await ch.send({
        embeds: [{ title: a.label, description: a.answer || '(No answer)', color: 0x378bff }],
        allowedMentions: { parse: [] }
      });
    }
    await queueActions(
      g,
      'ticket_open',
      i.user,
      { ticket: ticketId, channel: ch.id },
      ticketId
    ).catch(() => {});
    await logEvent(g, 'ticket_open', 'Ticket opened: ' + ticketId, ch.id, u).catch(() => {});
    await audit(g.id, u, 'ticket.open', { id: ticketId, channel: ch.id });
    await reply(i, 'Ticket: <#' + ch.id + '>');
  } catch (e) {
    if (!ch) {
      await col().deleteOne({ guild_id: g.id, id: ticketId, status: 'creating' });
    }
    throw e;
  }
}

export async function closeSupport(g, r, actor, reason='', resolved=false) {
  const closeReason=String(reason??'').trim().slice(0,1000)||'No reason provided.';
  r={...r,closedBy:actor,closeReason,closedAs:resolved?'resolved':'closed'};
  const changed = await col().updateOne(
    { guild_id: g.id, id: r.id, status: 'open' },
    { $set: { status: 'closing',closedBy:actor,closeReason,closedAs:r.closedAs } }
  );
  requireThat(changed.modifiedCount, 'Ticket state changed');
  try {
    const ch = await g.channels.fetch(r.channel);
    const policy = r.policy ?? {};
    const opener = await g.client.users.fetch(r.opener).catch(() => null);
    if (policy.closingMessage) {
      await ch
        .send(
          await renderGuildMessage(
            policy.closingMessage,
            ticketContext(g, opener, ch, r)
          )
        )
        .catch(() => {});
    }
    const transcriptChannel=policy.transcriptChannel??policy.logChannel??'';
    if ((policy.transcriptEnabled??(!!policy.logChannel||policy.transcriptDM)) && (transcriptChannel||policy.transcriptDM)) {
      const files = await transcriptFiles(ch, r.id);
      if (transcriptChannel) {
        const log = await g.channels.fetch(transcriptChannel).catch(() => null);
        if (
          log?.isSendable() &&
          log.permissionOverwrites.cache.get(g.id)?.deny.has(P.ViewChannel)
        ) {
          await log
            .send(
              systemResponse(
                { files },
                {
                  title: '◆ Ticket transcript',
                  description: 'Ticket ' + r.id + ' — latest messages attached.'
                }
              )
            )
            .catch(() => {});
        }
      }
      if (policy.transcriptDM && opener) {
        await opener
          .send(
            systemResponse(
              { files },
              { title: '◆ Ticket transcript', description: 'Your ticket transcript is attached.' }
            )
          )
          .catch(() => {});
      }
    }
    for (const id of [r.opener, ...r.participants]) {
      await ch.permissionOverwrites.edit(id, { ViewChannel: false });
    }
    if(policy.closedCategory)await ch.setParent(policy.closedCategory,{lockPermissions:false});
    await configuredMessage(g,ch,r,'supportMessage',opener).catch(()=>{});
    await ch.send({embeds:[{title:resolved?'Ticket resolved':'Ticket closed',color:resolved?0x39b987:0xd8a860,fields:[{name:'Closed by',value:'<@'+actor+'>'},{name:'Reason',value:closeReason}]}],components:controlRow(g,r,['transcript','reopen','delete']),allowedMentions:{parse:[]}});
    await ticketLog(g,r,'closed');
    await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'closing' },
      { $set: { status: 'closed', closedAt: new Date(),closedBy:actor,closeReason,closedAs:r.closedAs,...(policy.autoDeleteMinutes>0?{autoDeleteAt:new Date(Date.now()+policy.autoDeleteMinutes*60000)}:{}) } }
    );
    const user = await g.client.users.fetch(r.opener).catch(() => null);
    if (user) await user.send({
      embeds: [{ title: '◆ How was your support experience?', description: 'Choose a rating from 1 to 5 for ticket ' + r.id, color: 0x378bff }],
      components: [{ type: 1, components: [{ type: 3, custom_id: 'nx:ticketrate:' + g.id + ':' + r.id, placeholder: 'Rate support', options: [1,2,3,4,5].map(n => ({label: n + ' star' + (n === 1 ? '' : 's'), value: String(n)})) }] }],
      allowedMentions: { parse: [] }
    }).catch(() => {});
    await queueActions(
      g,
      'ticket_close',
      user,
      { ticket: r.id, channel: r.channel },
      r.id + ':close:' + Date.now()
    ).catch(() => {});
    await logEvent(g, 'ticket_close', 'Ticket closed: ' + r.id, r.channel, r.opener).catch(() => {});
    await audit(g.id, actor, 'ticket.panel.close', { id: r.id });
  } catch (e) {
    await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'closing' },
      { $set: { status: 'needs_review' } }
    );
    throw e;
  }
}

export async function extendedTicket(i, op) {

  const g = i.guild,
    u = i.user.id;
  if (op === 'rate') {
    const id = text(i, 'ticket');
    const r = await col().updateOne(
      { guild_id: g.id, id, opener: u, status: 'closed', rating: { $exists: false } },
      { $set: { rating: num(i, 'rating') } }
    );
    requireThat(r.modifiedCount, 'Closed ticket not found or already rated');
    return reply(i, 'Feedback saved.');
  }
  const r = await col().findOne({ guild_id: g.id, channel: i.channelId });
  requireThat(r, 'Not a panel-created ticket');
  const staff =
    i.memberPermissions.has(P.Administrator) ||
    (r.staffRoles ?? [r.staffRole]).some((x) => i.member.roles.cache.has(x));
  requireThat(staff || (op === 'close' && r.opener === u), 'Support staff required');
  if (op === 'close'||op==='resolve') {
    await closeSupport(g, r, u,i.options?.getString?.('reason'),op==='resolve');
    return reply(i, 'Ticket closed. Feedback sent by DM when available. ID ' + r.id);
  }
  if (op === 'reopen') {
    requireThat(r.status === 'closed', 'Ticket is not closed');
    await sqlTx(async (db, session) => {
      await db
        .collection('guilds')
        .updateOne({ id: g.id }, { $inc: { support_serial: 1 } }, { session });
      const n = await db.collection('support_tickets').countDocuments(
        {
          guild_id: g.id,
          opener: r.opener,
          panel: r.panel,
          status: {
            $in: [
              'creating',
              'open',
              'reopening',
              'editing_participants',
              'closing',
              'needs_review'
            ]
          }
        },
        { session }
      );
      requireThat(n < (r.policy?.maxOpen ?? 1), 'Opener has too many tickets');
      const change = await db
        .collection('support_tickets')
        .updateOne(
          { guild_id: g.id, id: r.id, status: 'closed' },
          { $set: { status: 'reopening' } },
          { session }
        );
      requireThat(change.modifiedCount, 'Ticket changed');
    });
    try {
      if(r.policy?.closedCategory)await i.channel.setParent(r.policy.category||null,{lockPermissions:false});
      for (const id of [r.opener, ...r.participants]) {
        await i.channel.permissionOverwrites.edit(id, access);
      }
      await col().updateOne(
        { guild_id: g.id, id: r.id, status: 'reopening' },
        { $set: { status: 'open', lastActivity: new Date() },$unset:{autoDeleteAt:'',closedBy:'',closeReason:'',closedAs:''} }
      );
      await configuredMessage(g,i.channel,{...r,closedBy:null,closeReason:''},'reopenedMessage',i.user,['claim','resolve','close','files']).catch(()=>{});
      await ticketLog(g,r,'reopened');
      await audit(g.id, u, 'ticket.reopen', { id: r.id });
      return reply(i, 'Reopened.');
    } catch (e) {
      await col().updateOne({ guild_id: g.id, id: r.id }, { $set: { status: 'needs_review' } });
      throw e;
    }
  }
  if(op==='transcript'){requireThat(i.channel.permissionOverwrites.cache.get(g.id)?.deny.has(P.ViewChannel),'Ticket must be private');return reply(i,{files:await transcriptFiles(i.channel,r.id)});}
  requireThat(r.status === 'open', 'Ticket is not open');
  if (['add', 'remove'].includes(op)) {
    const other = i.options.getUser('user');
    requireThat(
      !other.bot && other.id !== r.opener && other.id !== g.client.user.id,
      'Invalid participant'
    );
    await g.members.fetch(other.id);
    const reserved = await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'open' },
      { $set: { status: 'editing_participants' } }
    );
    requireThat(reserved.modifiedCount, 'Ticket changed');
    try {
      if (op === 'add') {
        requireThat(r.participants.length < 10, 'Participant limit reached');
        await i.channel.permissionOverwrites.edit(other.id, access);
        await col().updateOne(
          { guild_id: g.id, id: r.id, status: 'editing_participants' },
          { $addToSet: { participants: other.id } }
        );
      } else {
        requireThat(r.participants.includes(other.id), 'Not a participant');
        await i.channel.permissionOverwrites.edit(other.id, { ViewChannel: false });
        await col().updateOne(
          { guild_id: g.id, id: r.id, status: 'editing_participants' },
          { $pull: { participants: other.id } }
        );
      }
      await col().updateOne(
        { guild_id: g.id, id: r.id, status: 'editing_participants' },
        { $set: { status: 'open' } }
      );
    } catch (e) {
      await col().updateOne(
        { guild_id: g.id, id: r.id, status: 'editing_participants' },
        { $set: { status: 'needs_review' } }
      );
      throw e;
    }
    await audit(g.id, u, 'ticket.participant.' + op, { id: r.id, target: other.id });
    return reply(i, 'Participant ' + op + ' complete.');
  }
  if (op === 'claim') {
    requireThat(r.policy?.claiming!==false,'Claiming disabled for this panel');
    const changed = await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'open', claimedBy: { $exists: false } },
      { $set: { claimedBy: u } }
    );
    requireThat(changed.modifiedCount, 'Ticket already claimed');
    await configuredMessage(g,i.channel,r,'claimMessage',i.user).catch(()=>{});
    return reply(i, 'Ticket claimed.');
  }
  if (op === 'unclaim') {
    await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'open' },
      { $unset: { claimedBy: '' } }
    );
    return reply(i, 'Ticket unclaimed.');
  }
  if (op === 'transfer') {
    const member = await g.members.fetch(i.options.getUser('user').id);
    requireThat(
      member.permissions.has(P.ManageChannels) ||
        (r.staffRoles ?? [r.staffRole]).some((x) => member.roles.cache.has(x)),
      'Select support staff'
    );
    await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'open' },
      { $set: { claimedBy: member.id } }
    );
    return reply(i, 'Ticket transferred.');
  }
  if (op === 'rename') {
    const name = text(i, 'name')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 95);
    requireThat(name, 'Invalid name');
    await i.channel.setName(name);
    return reply(i, 'Ticket renamed.');
  }
  if (op === 'lock' || op === 'unlock') {
    await i.channel.permissionOverwrites.edit(r.opener, { SendMessages: op === 'unlock' });
    return reply(i, 'Ticket ' + op + ' complete.');
  }
  if (op === 'priority') {
    await col().updateOne(
      { guild_id: g.id, id: r.id, status: 'open' },
      { $set: { priority: text(i, 'priority') } }
    );
    return reply(i, 'Priority updated.');
  }
  if (op === 'transcript') {
    requireThat(
      i.channel.permissionOverwrites.cache.get(g.id)?.deny.has(P.ViewChannel),
      'Ticket must deny public visibility'
    );
    const files = await transcriptFiles(i.channel, r.id);
    await audit(g.id, u, 'ticket.transcript', { id: r.id });
    return reply(i, { files });
  }
}

export async function ticketActivity(m) {
  {
    await col().updateOne(
      { guild_id: m.guildId, channel: m.channelId, status: 'open' },
      { $set: { lastActivity: new Date() } }
    );
  }
}

export async function expireTickets(g) {

  const rows = await col().find({ guild_id: g.id, status: 'open' }).limit(500).toArray();
  for (const r of rows
    .filter(
      (r) =>
        (r.policy?.inactiveHours ?? 0) > 0 &&
        Date.now() - r.lastActivity.getTime() >
          (r.policy?.inactiveHours ?? 0) * 3600000
    )
    .slice(0, 10)) {
    await closeSupport(g, r, g.client.user.id,'Automatically closed after inactivity.').catch(() => {});
  }
  const due=await col().find({guild_id:g.id,status:'closed',autoDeleteAt:{$exists:true,$lte:new Date()}}).limit(10).toArray();
  for(const row of due)if(row.policy?.autoDeleteMinutes>0&&row.autoDeleteAt instanceof Date&&row.autoDeleteAt.getTime()<=Date.now())await deleteClosedTicket(g,row,g.client.user.id,null,row.autoDeleteAt).catch(()=>{});
}

export async function closeTicketsOnLeave(member){const rows=await col().find({guild_id:member.guild.id,opener:member.id,status:'open'}).limit(100).toArray();for(const row of rows)if(row.policy?.closeOnLeave)await closeSupport(member.guild,row,member.guild.client.user.id,'The member left the server.').catch(()=>{});}

export async function panelTickets(guild) {
  return col()
    .find({ guild_id: guild }, { projection: { _id: 0, answer: 0 } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
}

// Both scheduled deletion and manual controls use the same atomic state transition.
export async function deleteClosedTicket(g,row,actor,onScheduled,expectedDue){
 const changed=await col().updateOne({guild_id:g.id,id:row.id,status:'closed',...(expectedDue?{autoDeleteAt:expectedDue}:{})},{$set:{status:'deleting'}});
 requireThat(changed.modifiedCount,'Ticket changed');
 try{
  const ch=await g.channels.fetch(row.channel);
  requireThat(ch?.id===row.channel&&ch.guildId===g.id&&ch.type===ChannelType.GuildText&&ch.permissionOverwrites.cache.get(g.id)?.deny.has(P.ViewChannel),'Ticket channel could not be verified as private');
  await configuredMessage(g,ch,row,'deleteMessage',null).catch(()=>{});
  if(onScheduled){await onScheduled();await new Promise(resolve=>setTimeout(resolve,3000));}
  await ch.delete('Nexus ticket deletion');
  await col().updateOne({guild_id:g.id,id:row.id,status:'deleting'},{$set:{status:'deleted',deletedAt:new Date()},$unset:{autoDeleteAt:''}});
  await ticketLog(g,row,'deleted');await audit(g.id,actor,'ticket.delete',{id:row.id});
 }catch(e){await col().updateOne({guild_id:g.id,id:row.id,status:'deleting'},{$set:{status:'needs_review'}});throw e;}
}

// Member-facing ticket controls replace slash commands; enforce opener/staff on every click.
export async function ticketControl(i) {
  const [, action, a, b] = i.customId.split(':');
  if (action === 'ticketrate') {
    const rating = Number(i.values?.[0]);
    requireThat(Number.isInteger(rating) && rating >= 1 && rating <= 5, 'Invalid rating');
    const changed = await col().updateOne({ guild_id: a, id: b, opener: i.user.id, status: 'closed', rating: { $exists: false } }, { $set: { rating } });
    requireThat(changed.modifiedCount, 'Ticket unavailable or already rated');
    return i.update({ embeds: [{ title: '✓ Feedback saved', description: 'Thank you for rating support.', color: 0x35c98a }], components: [] });
  }
  requireThat(i.guildId&&(action==='ticketclose'||action==='ticketctl'),'Invalid ticket control');
  const row=await col().findOne({guild_id:i.guildId,id:a,channel:i.channelId});
  requireThat(row,'Ticket not found');
  const rawOp=action==='ticketclose'?'close':b,op=rawOp==='close-reason'?'close':rawOp==='resolve-reason'?'resolve':rawOp,staff=i.memberPermissions.has(P.Administrator)||(row.staffRoles??[row.staffRole]).some(x=>i.member.roles.cache.has(x));
  requireThat(staff||row.opener===i.user.id&&['close','confirm','cancel','files'].includes(op),'Support staff required');
  requireThat(row.policy?.buttons?.[op]?.enabled!==false&&(op!=='resolve'||row.policy?.buttons?.resolve?.enabled===true),'Control disabled');
  if(op==='confirm')requireThat(row.policy?.buttons?.close?.enabled!==false,'Close control disabled');
  if(op==='claim')requireThat(row.policy?.claiming!==false,'Claiming disabled');
  if(['close','confirm','cancel','claim','resolve','files'].includes(op))requireThat(row.status==='open','Ticket is not open');
  if(op==='confirm')requireThat(row.policy?.askConfirmation!==false,'Confirmation no longer required');
  if(rawOp==='close'&&row.policy?.askConfirmation!==false){const p=await renderGuildMessage(row.policy?.confirmationMessage??{content:'Close this ticket?'},ticketContext(i.guild,i.user,i.channel,row));return i.reply({...managedRows(p,controlRow(i.guild,row,['confirm','cancel'])),flags:(p.flags??0)|64});}
  if(op==='cancel')return i.update(i.message.flags.has(32768)?{components:[{type:10,content:'Close cancelled.'}]}:{content:'Close cancelled.',embeds:[],components:[]});
  if(i.isButton()&&['close','confirm','resolve'].includes(rawOp))return i.showModal({custom_id:'nx:ticketctl:'+a+':'+(op==='resolve'?'resolve':'close')+'-reason',title:op==='resolve'?'Resolve ticket':'Close ticket',components:[{type:1,components:[{type:4,custom_id:'reason',label:'Reason (optional)',style:2,required:false,max_length:1000}]}]});
  if(i.isModalSubmit()&&!['close-reason','resolve-reason'].includes(rawOp))throw Error('Invalid ticket modal');
  await i.deferReply({flags:64});
  if(i.isModalSubmit()){await closeSupport(i.guild,row,i.user.id,i.fields.getTextInputValue('reason'),op==='resolve');return reply(i,'Ticket '+(op==='resolve'?'resolved':'closed')+'.');}
  if(op==='files'){requireThat(i.channel.permissionsFor(i.member)?.has(P.ViewChannel),'Ticket is not accessible');const messages=await i.channel.messages.fetch({limit:100});const files=[...messages.values()].flatMap(m=>[...m.attachments.values()]).slice(0,30);return reply(i,{content:files.map(f=>f.name+' — '+f.url).join('\n').slice(0,1900)||'No files in the latest 100 messages.'});}
  if(op==='delete'){requireThat(staff&&row.status==='closed','Close the ticket first');return deleteClosedTicket(i.guild,row,i.user.id,()=>i.editReply({content:'Ticket deletion scheduled.'}));}
  return extendedTicket(i,op==='confirm'?'close':op);

}

// Dashboard adapter: same existing permission and ticket transaction logic as slash handlers.
export async function dashboardTicketAction(g, member, id, action, input = {}) {
  const allowed = ['claim','unclaim','transfer','rename','lock','unlock','priority','add','remove','close','resolve','reopen','transcript'];
  requireThat(allowed.includes(action), 'Invalid ticket action');
  const row = await col().findOne({ guild_id: g.id, id });
  if (!row) {
    const legacy = (await q('record.get', [g.id, 'tickets', id])).rows[0];
    requireThat(legacy && action === 'close', 'Legacy ticket only supports archival');
    const ch = await g.channels.fetch(legacy.data.channel);
    requireThat(ch?.permissionOverwrites && member.permissions.has(P.ManageChannels), 'Manage Channels required');
    await ch.permissionOverwrites.edit(id, { ViewChannel: false });
    await q('record.tickets.delete', [g.id, id]);
    await audit(g.id, member.id, 'ticket.close', { channel: ch.id });
    return { message: 'Legacy ticket archived' };
  }
  const ch = await g.channels.fetch(row.channel);
  requireThat(ch?.permissionsFor(member)?.has(P.ViewChannel), 'Ticket is not accessible');
  let user = null;
  if (['transfer','add','remove'].includes(action)) {
    requireThat(/^\d{17,22}$/.test(input.user ?? ''), 'Choose a member ID');
    user = (await g.members.fetch(input.user)).user;
  }
  if (action === 'priority') requireThat(['low','normal','high','urgent'].includes(input.priority), 'Invalid priority');
  if (action === 'rename') requireThat(typeof input.name === 'string' && input.name.length <= 95 && input.name.trim(), 'Invalid channel name');
  let result;
  const i = {
    guild: g, guildId: g.id, user: member.user, member, memberPermissions: ch.permissionsFor(member),
    channel: ch, channelId: ch.id, options: { getUser: () => user, getString: key => input[key] },
    editReply: async payload => { result = payload; }
  };
  await extendedTicket(i, action);
  if (result?.files?.length) return { files: result.files.map(file => ({ name: file.name, base64: file.attachment.toString('base64') })) };
  return { message: result?.embeds?.[0]?.description ?? 'Ticket updated' };
}
