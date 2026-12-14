import { getDatabase, sqlTx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { requireThat, reply, text } from '../commands/common.js';
import { randomUUID } from 'node:crypto';

const prefs = () => getDatabase().collection('social_preferences');

export async function socialAllowed(g, u) {
  const c = await config(g, 'social');
  const r = await prefs().findOne({ guild_id: g, user_id: u });
  return r?.actions ?? !c.requireOptIn;
}

export async function relationship(i, op) {
  const g = i.guildId,
    u = i.user.id,
    c = await config(g, 'social');
  requireThat(
    c.enabled && (op === 'preferences' || op === 'end' || op === 'status' || c.relationships),
    'Relationship feature disabled'
  );
  const col = getDatabase().collection('relationships');
  if (op === 'preferences') {
    const yes = i.options.getBoolean('allow');
    await prefs().updateOne(
      { guild_id: g, user_id: u },
      { $set: { relationships: yes, actions: yes } },
      { upsert: true }
    );
    return reply(
      i,
      yes
        ? 'Opted in to friendly actions and requests.'
        : 'Opted out of friendly actions and new relationship requests. Existing bonds can be ended.'
    );
  }
  if (op === 'status') {
    const r = await col.findOne({ guild_id: g, status: 'active', members: u });
    return reply(
      i,
      r ? 'Community bond with <@' + r.members.find((x) => x !== u) + '>' : 'No active bond'
    );
  }
  if (op === 'end') {
    const r = await col.updateOne(
      { guild_id: g, status: 'active', members: u },
      { $set: { status: 'ended', endedAt: new Date() } }
    );
    return reply(i, r.modifiedCount ? 'Bond ended.' : 'No active bond');
  }
  if (op === 'request') {
    const v = i.options.getUser('user');
    requireThat(v.id !== u && !v.bot, 'Choose another member');
    const both = await prefs()
      .find({ guild_id: g, user_id: { $in: [u, v.id] }, relationships: true })
      .toArray();
    requireThat(both.length === 2, 'Both members must opt in first');
    const id = randomUUID();
    await col.insertOne({
      guild_id: g,
      id,
      from: u,
      to: v.id,
      members: [u, v.id],
      status: 'pending',
      expires: new Date(Date.now() + 3600000)
    });
    if(i.commandName==='bond'){
      const delivered=await v.send({content:i.user.username+' sent a private bond request. Use /bond purpose action:accept id:'+id+' (or decline). Expires in one hour.',allowedMentions:{parse:[]}}).then(()=>true).catch(()=>false);
      if(!delivered){await col.updateOne({guild_id:g,id,status:'pending'},{$set:{status:'declined'}});requireThat(false,'Recipient cannot receive DMs');}
      return reply(i,'Private request delivered. Your partner may accept or decline.');
    }
    return reply(
      i,
      'Private request ' +
        id +
        ' — share with ' +
        v.username +
        '; expires in 1 hour. Recipient must accept.'
    );
  }
  const id = text(i, 'id');
  const r = await col.findOne({
    guild_id: g,
    id,
    to: u,
    status: 'pending',
    expires: { $gt: new Date() }
  });
  requireThat(r, 'Request unavailable');
  if (op === 'decline') {
    await col.updateOne({ guild_id: g, id, status: 'pending' }, { $set: { status: 'declined' } });
    return reply(i, 'Request declined.');
  }
  await sqlTx(async (db, session) => {
    await db
      .collection('guilds')
      .updateOne({ id: g }, { $inc: { relationship_serial: 1 } }, { session });
    const n = await db
      .collection('social_preferences')
      .countDocuments(
        { guild_id: g, user_id: { $in: r.members }, relationships: true },
        { session }
      );
    requireThat(n === 2, 'Both participants must remain opted in');
    requireThat(
      !(await db
        .collection('relationships')
        .findOne({ guild_id: g, status: 'active', members: { $in: r.members } }, { session })),
      'A participant already has an active bond'
    );
    const changed = await db
      .collection('relationships')
      .updateOne(
        { guild_id: g, id, to: u, status: 'pending', expires: { $gt: new Date() } },
        { $set: { status: 'active', acceptedAt: new Date() }, $unset: { expires: '' } },
        { session }
      );
    requireThat(changed.modifiedCount, 'Request changed');
  });
  return reply(i, 'Community bond accepted. Either participant may end it at any time.');
}
