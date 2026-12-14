import { config } from '../global_addons/config_service.js';
import { getDatabase, audit, q, sqlTx } from '../global_addons/db.js';
import { requireThat, reply, text, num } from '../commands/common.js';
import { randomUUID } from 'node:crypto';
import { PermissionFlagsBits as P } from 'discord.js';

const col = () => getDatabase().collection('case_material');

export async function caseMaterial(i, op) {
  requireThat(i.memberPermissions.has(P.ModerateMembers), 'Moderate Members required');
  const id = num(i, 'case'),
    r = (await q('case.get', [i.guildId, id])).rows[0];
  requireThat(r, 'Case not found');
  const materialId = randomUUID(),
    base = {
      guild_id: i.guildId,
      case: id,
      id: materialId,
      actor: i.user.id,
      createdAt: new Date()
    };
  if (op === 'amend') {
    await col().insertOne({ ...base, kind: 'amendment', note: text(i, 'note').slice(0, 1000) });
    await audit(i.guildId, i.user.id, 'case.amend', { case: id, material: materialId });
    return reply(i, 'Amendment appended without changing original case.');
  }
  if (op === 'evidence') {
    const a = i.options.getAttachment('file');
    requireThat(a && a.size <= 1000000, 'Evidence file must be 1 MB or smaller');
    const url = new URL(a.url);
    requireThat(
      url.protocol === 'https:' &&
        ['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname),
      'Discord attachment required'
    );
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    requireThat(response.ok, 'Attachment unavailable');
    let bytes = 0,
      parts = [];
    for await (const chunk of response.body) {
      bytes += chunk.length;
      requireThat(bytes <= 1000000, 'Attachment exceeds 1 MB');
      parts.push(Buffer.from(chunk));
    }
    const retention = (await config(i.guildId, 'mod_policy')).evidenceDays;
    requireThat(retention > 0, 'Evidence storage disabled');
    await sqlTx(async (db, session) => {
      await db
        .collection('guilds')
        .updateOne({ id: i.guildId }, { $inc: { evidence_serial: 1 } }, { session });
      const c = db.collection('case_material');
      requireThat(
        (await c.countDocuments({ guild_id: i.guildId, case: id, kind: 'evidence' }, { session })) <
          10,
        'Evidence limit 10 files per case'
      );
      await c.insertOne(
        {
          ...base,
          kind: 'evidence',
          name: a.name.slice(0, 100),
          bytes,
          data: Buffer.concat(parts),
          expires: new Date(Date.now() + retention * 86400000)
        },
        { session }
      );
    });
    await audit(i.guildId, i.user.id, 'case.evidence', { case: id, material: materialId, bytes });
    return reply(i, 'Evidence retained privately. ID ' + materialId);
  }
  const list = await col()
    .find({ guild_id: i.guildId, case: id }, { projection: { data: 0, _id: 0 } })
    .limit(50)
    .toArray();
  return reply(
    i,
    list
      .map((x) => x.kind + ' · ' + x.id + ' · ' + (x.note ?? x.name))
      .join('\n')
      .slice(0, 1900) || 'No evidence or amendments.'
  );
}

export async function caseMaterials(g, id) {
  return col()
    .find({ guild_id: g, case: id }, { projection: { data: 0, _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
}

export async function evidenceFile(g, id) {
  return col().findOne({ guild_id: g, id, kind: 'evidence' });
}
