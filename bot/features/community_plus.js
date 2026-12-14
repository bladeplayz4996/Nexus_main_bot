import { systemResponse } from '../global_addons/response_style.js';
import { getDatabase, q, audit } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { requireThat, reply, text, num } from '../commands/common.js';
import { PermissionFlagsBits as P } from 'discord.js';

export async function counting(m) {
  const c = await config(m.guildId, 'counting');
  if (!c.enabled || m.channelId !== c.channel) {
    return false;
  }
  const col = getDatabase().collection('counting_state'),
    filter = { guild_id: m.guildId };
  await col.updateOne(
    filter,
    { $setOnInsert: { next: c.start, last: null, high: 0 } },
    { upsert: true }
  );
  const r = await col.findOne(filter),
    valid =
      /^\d{1,12}$/.test(m.content.trim()) &&
      Number(m.content.trim()) === r.next &&
      (!c.alternate || r.last !== m.author.id);
  if (valid) {
    const changed = await col.updateOne(
      { ...filter, next: r.next, last: r.last },
      { $inc: { next: 1 }, $set: { last: m.author.id }, $max: { high: r.next } }
    );
    if (changed.modifiedCount) {
      await m.react('✅').catch(() => {});
    } else {
      await m.react('⚠️').catch(() => {});
    }
  } else {
    if (c.resetOnError) {
      const changed = await col.updateOne(
        { ...filter, next: r.next, last: r.last },
        { $set: { next: c.start, last: null } }
      );
      if (changed.modifiedCount) {
        await m.reply(
          systemResponse(
            {
              content: 'Count reset. Start again at ' + c.start + '.',
              allowedMentions: { parse: [], repliedUser: false }
            },
            { tone: 'info' }
          )
        );
      }
    } else {
      await m.react('❌').catch(() => {});
    }
  }
  return true;
}

export async function communityPlus(i, op) {
  const g = i.guild;
  if (op === 'count-status') {
    const c = await config(g.id, 'counting');
    requireThat(c.enabled, 'Counting disabled');
    const r = await getDatabase().collection('counting_state').findOne({ guild_id: g.id });
    return reply(i, 'Next number: ' + (r?.next ?? c.start) + ' · highest: ' + (r?.high ?? 0));
  }
  if (op === 'count-reset') {
    requireThat(i.memberPermissions.has(P.ManageGuild), 'Manage Server required');
    const c = await config(g.id, 'counting');
    await getDatabase()
      .collection('counting_state')
      .updateOne({ guild_id: g.id }, { $set: { next: c.start, last: null } }, { upsert: true });
    await audit(g.id, i.user.id, 'count.reset', {});
    return reply(i, 'Count reset.');
  }
  const c = await config(g.id, 'temporary_voice');
  // Existing rooms remain manageable after a trigger is disabled.
  const ch = i.member.voice.channel;
  requireThat(ch, 'Join your voice room first');
  const r = (await q('record.voice_rooms.get', [g.id, ch.id])).rows[0];
  requireThat(r && r.data.owner === i.user.id, 'You must own a Nexus temporary room');
  if (op === 'voice-name') {
    await ch.setName(text(i, 'name').slice(0, 100));
    return reply(i, 'Room renamed.');
  }
  if (op === 'voice-limit') {
    await ch.setUserLimit(num(i, 'limit'));
    return reply(i, 'Room limit changed.');
  }
  if (op === 'voice-lock' || op === 'voice-unlock') {
    await ch.permissionOverwrites.edit(g.id, { Connect: op === 'voice-lock' ? false : null });
    return reply(
      i,
      op === 'voice-lock'
        ? 'Room locked for @everyone (explicit role allows still apply).'
        : 'Default room access restored.'
    );
  }
  if (op === 'voice-transfer') {
    const u = i.options.getUser('user');
    requireThat(
      u.id !== i.user.id && !u.bot && ch.members.has(u.id),
      'Choose another member in your room'
    );
    const updated = await q('record.version_update', [
      g.id,
      'voice_rooms',
      ch.id,
      JSON.stringify({ owner: u.id }),
      i.user.id,
      r.revision
    ]);
    requireThat(updated.rowCount, 'Room changed');
    return reply(i, 'Room ownership transferred.');
  }
}
