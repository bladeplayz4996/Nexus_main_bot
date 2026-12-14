import { config } from '../global_addons/config_service.js';
import { getDatabase, audit } from '../global_addons/db.js';
import { reply, requireThat, text } from '../commands/common.js';
import { PermissionFlagsBits as P } from 'discord.js';

export async function ticketStaff(i, op) {
  const c = await config(i.guildId, 'tickets');
  requireThat(c.enabled, 'Tickets disabled');
  const staff =
    i.memberPermissions.has(P.ManageChannels) ||
    (c.supportRole && i.member.roles.cache.has(c.supportRole));
  requireThat(staff, 'Support staff required');
  const col = getDatabase().collection('records'),
    filter = { guild_id: i.guildId, kind: 'tickets', 'data.channel': i.channelId },
    r = await col.findOne(filter);
  requireThat(r, 'This is not an active ticket');
  if (op === 'claim') {
    const x = await col.updateOne(
      { ...filter, 'data.claimedBy': { $exists: false } },
      { $set: { 'data.claimedBy': i.user.id, 'data.claimedAt': new Date() }, $inc: { revision: 1 } }
    );
    requireThat(x.modifiedCount, 'Ticket is already claimed');
    await audit(i.guildId, i.user.id, 'ticket.claim', { channel: i.channelId });
    return reply(i, 'Ticket claimed.');
  }
  if (op === 'priority') {
    await col.updateOne(filter, {
      $set: { 'data.priority': text(i, 'priority') },
      $inc: { revision: 1 }
    });
    await audit(i.guildId, i.user.id, 'ticket.priority', {
      channel: i.channelId,
      priority: text(i, 'priority')
    });
    return reply(i, 'Priority updated.');
  }
  if (op === 'transcript') {
    requireThat(
      i.channel.permissionOverwrites.cache.get(i.guildId)?.deny.has(P.ViewChannel),
      'Ticket channel must be private'
    );
    const messages = await i.channel.messages.fetch({ limit: 100 });
    const lines = [...messages.values()]
      .reverse()
      .map(
        (m) =>
          m.createdAt.toISOString() +
          ' ' +
          m.author.username +
          ' (' +
          m.author.id +
          '): ' +
          m.content +
          ' [attachments: ' +
          m.attachments.size +
          ']'
      );
    await audit(i.guildId, i.user.id, 'ticket.transcript', {
      channel: i.channelId,
      count: lines.length
    });
    return reply(i, {
      content:
        'Private transcript of the latest 100 messages. Handle according to server privacy policy.',
      files: [
        { attachment: Buffer.from(lines.join('\n')), name: 'nexus-ticket-' + i.channelId + '.txt' }
      ]
    });
  }
}
