// Database operations: bounded, named MySQL reads/writes.
// Every operation is named and explicitly registered; no user-supplied query language.
const now = () => new Date(),
  after = (ms) => new Date(Date.now() + ms),
  parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

const result = (rows = [], rowCount = rows.length) => ({ rows, rowCount });

const clean = (d) => {
  if (!d) {
    return null;
  }
  const { _id, ...v } = d;
  return v;
};

const id = (guild_id, kind, id) => ({ guild_id, kind, id });

const acct = (guild_id, user_id) => ({ guild_id, user_id });

const duplicate = (e) => e?.code === 11000;

export function createOps(db, session) {
  const c = (name) => db.collection(name),
    options = session ? { session } : {};
  const read = async (name, filter = {}, projection = null, sort = null, limit = 0) => {
    let cur = c(name).find(filter, {
      ...options,
      ...(projection
        ? { projection: { _id: 0, ...Object.fromEntries(projection.map((x) => [x, 1])) } }
        : { projection: { _id: 0 } })
    });
    if (sort) {
      cur = cur.sort(sort);
    }
    if (limit) {
      cur = cur.limit(limit);
    }
    return result(await cur.toArray());
  };
  const insert = async (name, doc, ignore = false) => {
    try {
      await c(name).insertOne(doc, options);
      return result([clean(doc)]);
    } catch (e) {
      if (ignore && duplicate(e)) {
        return result();
      }
      throw e;
    }
  };
  const update = async (name, filter, change, returning = false, upsert = false) => {
    if (returning) {
      const doc = await c(name).findOneAndUpdate(filter, change, {
        ...options,
        upsert,
        returnDocument: 'after'
      });
      return result(doc ? [clean(doc)] : []);
    }
    const r = await c(name).updateOne(filter, change, { ...options, upsert });
    return result([], r.matchedCount + r.upsertedCount);
  };
  const remove = async (name, filter, returning = false, many = false) => {
    if (returning) {
      const doc = await c(name).findOneAndDelete(filter, options);
      return result(doc ? [clean(doc)] : []);
    }
    const r = await c(name)[many ? 'deleteMany' : 'deleteOne'](filter, options);
    return result([], r.deletedCount);
  };
  const recget = (g, k, i) => read('records', id(g, k, i), null, null, 1);
  const recput = async (g, k, i, d, actor, mode = 'insert') => {
    const filter = id(g, k, i),
      data = parse(d),
      doc = { ...filter, data, actor, revision: 1, created_at: now(), updated_at: now() };
    if (mode === 'insert' || mode === 'ignore') {
      return insert('records', doc, mode === 'ignore');
    }
    const changes = {
      $set: { data, actor, updated_at: now() },
      $setOnInsert: {
        ...filter,
        created_at: now(),
        ...(mode === 'revision' ? {} : { revision: 1 })
      },
      ...(mode === 'revision' ? { $inc: { revision: 1 } } : {})
    };
    return update('records', filter, changes, true, true);
  };
  const recchange = (g, k, i, d) =>
    update('records', id(g, k, i), { $set: { data: parse(d), updated_at: now() } });
  const recdel = (g, k, i, ret = false) => remove('records', id(g, k, i), ret);
  const recname = async (g, k, n) => {
    const escaped = n.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&');
    return read(
      'records',
      { guild_id: g, kind: k, 'data.name': { $regex: '^' + escaped + '$', $options: 'i' } },
      null,
      null,
      1
    );
  };
  const next = async (key) => {
    const row = await c('sequences').findOneAndUpdate(
      { _id: key },
      { $inc: { value: 1 } },
      { ...options, upsert: true, returnDocument: 'after' }
    );
    return row.value;
  };
  const newJob = (i, g, k, d, due, ignore = false) =>
    insert(
      'jobs',
      {
        id: i,
        guild_id: g,
        kind: k,
        data: parse(d),
        due_at: new Date(due),
        status: 'pending',
        error: null
      },
      ignore
    );
  const jobUpsert = async (i, g, k, d, due, allowed) => {
    const old = await c('jobs').findOne({ id: i }, options);
    if (old && !allowed.includes(old.status)) {
      return result();
    }
    return update(
      'jobs',
      { id: i, ...(old ? { status: old.status } : {}) },
      {
        $set: {
          guild_id: g,
          kind: k,
          data: parse(d),
          due_at: new Date(due),
          status: 'pending',
          error: null
        },
        $setOnInsert: { id: i }
      },
      false,
      !old
    );
  };
  const totalAccounts = async (g, limit) =>
    result(
      await c('economy_accounts')
        .aggregate(
          [
            { $match: { guild_id: g } },
            { $addFields: { total: { $add: ['$wallet', '$bank'] } } },
            { $sort: { total: -1, user_id: 1 } },
            { $limit: limit },
            { $project: { _id: 0, guild_id: 0 } }
          ],
          options
        )
        .toArray()
    );
  const o = {};
  const reg = (name, fn) => (o[name] = fn);
  reg('record.rescue.upsert', (a) => recput(a[0], 'rescue', a[1], a[2], a[1], 'upsert'));
  reg('record.rescue.consume', (a) =>
    remove(
      'records',
      {
        ...id(a[0], 'rescue', a[1]),
        'data.hash': a[2],
        'data.expires': { $gt: Date.now() },
        'data.channel': a[3]
      },
      true
    )
  );
  reg('record.appeal.create', (a) => recput(a[0], 'appeals', a[1], a[2], a[3], 'ignore'));
  reg('record.role_panel_deployment.upsert', (a) =>
    recput(a[0], 'role_panel_deployment', a[1], a[2], a[3], 'upsert')
  );
  reg('record.entitlement.create', (a) =>
    recput(a[0], 'panel_entitlement', a[1], a[2], a[3], 'ignore')
  );
  reg('record.entitlement.delete', (a) => recdel(a[0], 'panel_entitlement', a[1]));
  reg('record.delivery_history.create', (a) =>
    recput(a[0], 'delivery_history', a[1], a[2], a[3], 'ignore')
  );
  reg('record.get', (a) => recget(a[0], a[1], a[2]));
  reg('record.quarantine.create', (a) => recput(a[0], 'quarantine', a[1], a[2], a[3], 'ignore'));
  reg('record.rob_optin.create', (a) => recput(a[0], 'rob_optin', a[1], {}, a[1], 'ignore'));
  reg('record.rob_optin.delete', (a) => recdel(a[0], 'rob_optin', a[1]));
  reg('record.connect4.get', (a) => recget(a[0], 'connect4', a[1]));
  reg('record.connect4.update', (a) => recchange(a[0], 'connect4', a[1], a[2]));
  reg('record.games.get', (a) => recget(a[0], 'games', a[1]));
  reg('record.games.update', (a) => recchange(a[0], 'games', a[1], a[2]));
  reg('record.connect4.create', (a) => recput(a[0], 'connect4', a[1], a[2], a[3]));
  reg('record.games.create', (a) => recput(a[0], 'games', a[1], a[2], a[3]));
  reg('xp.get', (a) => read('xp_accounts', acct(a[0], a[1]), ['xp'], null, 1));
  reg('xp.top10', (a) =>
    read('xp_accounts', { guild_id: a[0] }, ['user_id', 'xp'], { xp: -1, user_id: 1 }, 10)
  );
  reg('xp.adjust', async (a) => {
    const f = acct(a[0], a[1]);
    const xp = a[3] ? Math.max(0, a[2]) : { $max: [0, { $add: [{ $ifNull: ['$xp', 0] }, a[2]] }] };
    const r = await c('xp_accounts').updateOne(f, [{ $set: { ...f, xp } }], {
      ...options,
      upsert: true
    });
    return result([], r.matchedCount + r.upsertedCount);
  });
  reg('case.warnings', (a) =>
    read(
      'cases',
      { guild_id: a[0], target: a[1], kind: 'warn', active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: now() } }] },
      ['id', 'reason', 'points'],
      { id: -1 },
      15
    )
  );
  reg('case.clear_warnings', async (a) => {
    const r = await c('cases').updateMany(
      { guild_id: a[0], target: a[1], kind: 'warn' },
      { $set: { active: false } },
      options
    );
    return result([], r.modifiedCount);
  });
  reg('case.get', (a) => read('cases', { guild_id: a[0], id: a[1] }, null, null, 1));
  reg('record.locks.create', (a) => recput(a[0], 'locks', a[1], a[2], a[3], 'ignore'));
  reg('record.locks.get', (a) => recget(a[0], 'locks', a[1]));
  reg('record.locks.delete', (a) => recdel(a[0], 'locks', a[1]));
  reg('record.privacy.delete', (a) =>
    remove(
      'records',
      { guild_id: a[0], $or: [
        { id: a[1], kind: { $in: ['birthday', 'afk', 'rob_optin', 'auto_roast'] } },
        { kind: 'auto_roast_keywords', actor: a[1] }
      ] },
      false,
      true
    )
  );
  reg('record.bookmarks.delete_all', (a) =>
    remove('records', { guild_id: a[0], kind: 'bookmarks', actor: a[1] }, false, true)
  );
  reg('record.privacy.list', (a) =>
    read(
      'records',
      { guild_id: a[0], actor: a[1], kind: { $in: ['birthday', 'afk', 'rob_optin', 'bookmarks', 'fish_profile', 'pet_profile', 'shop_entitlement', 'auto_roast', 'auto_roast_keywords'] } },
      ['kind', 'id', 'data'],
      null,
      100
    )
  );
  reg('account.get', (a) =>
    read('economy_accounts', acct(a[0], a[1]), ['wallet', 'bank'], null, 1)
  );
  reg('record.bookmarks.list', (a) =>
    read(
      'records',
      { guild_id: a[0], kind: 'bookmarks', actor: a[1] },
      ['id', 'data'],
      { created_at: -1 },
      20
    )
  );
  reg('record.bookmarks.delete', (a) =>
    remove('records', { guild_id: a[0], kind: 'bookmarks', actor: a[1], id: a[2] })
  );
  reg('record.bookmarks.create', (a) => recput(a[0], 'bookmarks', a[1], a[2], a[3]));
  reg('record.afk.upsert', (a) => recput(a[0], 'afk', a[1], a[2], a[1], 'upsert'));
  reg('case.create', async (a) =>
    insert('cases', {
      id: await next('case:' + a[0]),
      guild_id: a[0],
      target: a[1],
      actor: a[2],
      kind: a[3],
      reason: a[4],
      ...(Number.isSafeInteger(a[5])&&a[5]>0?{duration:a[5]}:{}),
      active: true,
      created_at: now()
    })
  );
  reg('record.backups.get', (a) => recget(a[0], 'backups', a[1]));
  reg('record.voice_text.create', (a) => recput(a[0], 'voice_text', a[1], {}, a[2], 'ignore'));
  reg('record.voice_text.update', (a) => recchange(a[0], 'voice_text', a[1], a[2]));
  reg('record.voice_text.delete', (a) => recdel(a[0], 'voice_text', a[1]));
  reg('record.voice_text.get', (a) => recget(a[0], 'voice_text', a[1]));
  reg('record.forms.find_name', (a) => recname(a[0], 'forms', a[1]));
  reg('record.polls.create', (a) => recput(a[0], 'polls', a[1], a[2], a[3]));
  reg('record.suggestions.create', (a) => recput(a[0], 'suggestions', a[1], a[2], a[3]));
  reg('job.temp_role.upsert', (a) =>
    jobUpsert(a[0], a[1], 'expire_role', a[2], after(a[3] * 60000), ['applied', 'failed'])
  );
  reg('job.mute_role.upsert',(a)=>jobUpsert(a[0],a[1],'expire_role',a[2],after(a[3]*60000),['pending','applied','failed']));
  reg('job.delete', (a) => remove('jobs', { id: a[0] }));
  reg('record.factions.find_name', (a) => recname(a[0], 'factions', a[1]));
  reg('record.birthday.delete', (a) => recdel(a[0], 'birthday', a[1]));
  reg('job.temp_ban.create', (a) => newJob(a[0], a[1], 'expire_ban', a[2], after(a[3] * 60000)));
  reg('job.delayed_roles.create', (a) =>
    newJob(a[0], a[1], 'delayed_roles', a[2], after(a[3] * 1000), true)
  );
  reg('job.reminder.create', (a) => newJob(a[0], a[1], 'remind', a[2], after(a[3] * 60000)));
  reg('record.forms.get', (a) => recget(a[0], 'forms', a[1]));
  reg('record.form_submission.create', (a) =>
    recput(a[0], 'form_submissions', a[1], a[2], a[3], 'ignore')
  );
  reg('record.polls.get', (a) => recget(a[0], 'polls', a[1]));
  reg('record.polls.update', (a) => recchange(a[0], 'polls', a[1], a[2]));
  reg('account.ensure', (a) =>
    update(
      'economy_accounts',
      acct(a[0], a[1]),
      { $setOnInsert: { ...acct(a[0], a[1]), wallet: a[2], bank: a[3] } },
      false,
      true
    )
  );
  reg('account.locked_get', (a) =>
    read('economy_accounts', acct(a[0], a[1]), ['wallet', 'bank'], null, 1)
  );
  reg('guild.transaction_lock', (a) =>
    update('guilds', { id: a[0] }, { $inc: { transaction_version: 1 } })
  );
  reg('auction.active_count', async (a) =>
    result([
      {
        count: await c('records').countDocuments(
          { guild_id: a[0], kind: 'auction', 'data.seller': a[1], 'data.status': 'open' },
          options
        )
      }
    ])
  );
  reg('ledger.quest_count', async (a) =>
    result([
      {
        count: await c('economy_ledger').countDocuments(
          {
            guild_id: a[0],
            user_id: a[1],
            action: { $in: ['work', 'mine', 'fish', 'hunt', 'profession'] },
            delta_wallet: { $gt: 0 },
            created_at: { $gte: a[2] }
          },
          options
        )
      }
    ])
  );
  reg('ledger.create', async (a) =>
    insert('economy_ledger', {
      id: await next('ledger:' + a[0]),
      guild_id: a[0],
      user_id: a[1],
      action: a[2],
      delta_wallet: a[3],
      delta_bank: a[4],
      actor: a[5],
      reference: a[6],
      created_at: now()
    })
  );
  reg('account.update', (a) =>
    update('economy_accounts', acct(a[0], a[1]), { $set: { wallet: a[2], bank: a[3] } })
  );
  reg('record.rob_optin.get', (a) => recget(a[0], 'rob_optin', a[1]));
  reg('account.top10', (a) => totalAccounts(a[0], 10));
  reg('record.shop.list20', (a) =>
    read('records', { guild_id: a[0], kind: 'shop' }, ['id', 'data'], { created_at: 1 }, 20)
  );
  reg('shop.entitlements', (a) => read('records', { guild_id: a[0], kind: 'shop_entitlement', actor: a[1] }, ['id','data'], { created_at: -1 }, 100));
  reg('record.shop.get', (a) => recget(a[0], 'shop', a[1]));
  reg('record.shop.stock', (a) =>
    update('records', id(a[0], 'shop', a[1]), {
      $set: { 'data.stock': a[2] },
      $inc: { revision: 1 }
    })
  );
  reg('inventory.add', (a) =>
    update(
      'inventory',
      { ...acct(a[0], a[1]), item_id: a[2] },
      { $inc: { quantity: 1 }, $setOnInsert: { ...acct(a[0], a[1]), item_id: a[2] } },
      false,
      true
    )
  );
  reg('inventory.list', (a) =>
    read(
      'inventory',
      { ...acct(a[0], a[1]), quantity: { $gt: 0 } },
      ['item_id', 'quantity'],
      null,
      100
    )
  );
  reg('inventory.consume', (a) =>
    update(
      'inventory',
      { ...acct(a[0], a[1]), item_id: a[2], quantity: { $gt: 0 } },
      { $inc: { quantity: -1 } },
      true
    )
  );
  reg('record.sticky.get', (a) => recget(a[0], 'sticky', a[1]));
  reg('record.sticky.upsert', (a) => recput(a[0], 'sticky', a[1], a[2], a[3], 'upsert'));
  reg('job.delete_message.create', (a) =>
    newJob(a[0], a[1], 'delete_message', a[2], after(a[3] * 1000), true)
  );
  reg('record.afk.delete', (a) => recdel(a[0], 'afk', a[1], true));
  reg('record.afk.get', (a) => recget(a[0], 'afk', a[1]));
  reg('record.find_name', (a) => recname(a[0], a[1], a[2]));
  reg('record.tickets.create', (a) => recput(a[0], 'tickets', a[1], {}, a[1], 'ignore'));
  reg('record.tickets.update', (a) => recchange(a[0], 'tickets', a[1], a[2]));
  reg('record.tickets.delete', (a) => recdel(a[0], 'tickets', a[1]));
  reg('record.tickets.find_channel', (a) =>
    read(
      'records',
      { guild_id: a[0], kind: 'tickets', 'data.channel': a[1] },
      ['id', 'data'],
      null,
      1
    )
  );
  reg('record.giveaways.create', (a) => recput(a[0], 'giveaways', a[1], a[2], a[3]));
  reg('job.giveaway.create', (a) => newJob(a[0], a[1], 'giveaway', a[2], a[3]));
  reg('record.giveaways.get', (a) => recget(a[0], 'giveaways', a[1]));
  reg('record.giveaways.update', (a) => recchange(a[0], 'giveaways', a[1], a[2]));
  reg('persistent.panel.migrate', async ([g,panel,role,actor])=>{
    const cfg=(await read('configurations',{guild_id:g,module:'persistent_roles'},null,null,1)).rows[0];
    if(!cfg?.value?.enabled||cfg.value.role!==role)return result();
    const old=(await read('records',{guild_id:g,kind:'persistent_role','data.role':role})).rows;
    for(const row of old)await recput(g,'persistent_role_grant',panel+':'+row.id,{role,user:row.id,panel},actor,'upsert');
    await remove('records',{guild_id:g,kind:'persistent_role','data.role':role},false,true);
    await update('configurations',{guild_id:g,module:'persistent_roles'},{$set:{value:{...cfg.value,enabled:false},updated_at:now()},$inc:{revision:1}});
    return result();
  });
  reg('persistent.panel.clear', ([g,panel])=>remove('records',{guild_id:g,kind:'persistent_role_grant','data.panel':panel},false,true));
  reg('record.persistent_role.get', (a) =>
    read('records', { ...id(a[0], 'persistent_role', a[1]), 'data.role': a[2] }, ['id'], null, 1)
  );
  reg('record.persistent_role.upsert', (a) =>
    recput(a[0], 'persistent_role', a[1], a[2], a[3], 'upsert')
  );
  reg('xp.period_add', (a) =>
    update(
      'xp_periods',
      { guild_id: a[0], user_id: a[1], kind: a[2], period: a[3] },
      { $inc: { xp: a[4] }, $setOnInsert: { expires: after(100 * 86400000) } },
      true,
      true
    )
  );
  reg('xp.add', (a) =>
    update(
      'xp_accounts',
      acct(a[0], a[1]),
      { $inc: { xp: a[2] }, $setOnInsert: acct(a[0], a[1]) },
      true,
      true
    )
  );
  reg('record.voice_rooms.create', (a) => recput(a[0], 'voice_rooms', a[1], a[2], a[3]));
  reg('record.voice_rooms.get', (a) => recget(a[0], 'voice_rooms', a[1]));
  reg('record.voice_rooms.delete', (a) => recdel(a[0], 'voice_rooms', a[1]));
  reg('record.reaction_entitlement.create', (a) =>
    recput(a[0], 'reaction_entitlement', a[1], a[2], a[3], 'ignore')
  );
  reg('record.reaction_entitlement.delete', (a) =>
    recdel(a[0], 'reaction_entitlement', a[1], true)
  );
  reg('record.starboard.get', (a) => recget(a[0], 'starboard', a[1]));
  reg('record.starboard.create', (a) => recput(a[0], 'starboard', a[1], a[2], a[3], 'ignore'));
  reg('record.starboard.delete', (a) => recdel(a[0], 'starboard', a[1]));
  reg('record.security_event.create', (a) =>
    recput(a[0], 'security_event', a[1], a[2], a[3], 'ignore')
  );
  reg('record.security_event.count', async (a) =>
    result([
      {
        count: await c('records').countDocuments(
          {
            guild_id: a[0],
            kind: 'security_event',
            actor: a[1],
            created_at: { $gt: after(-(a[2]??60)*1000) }
          },
          options
        )
      }
    ])
  );
  reg('record.backups.create', (a) => recput(a[0], 'backups', a[1], a[2], a[3]));
  reg('record.feed_cursor.get', (a) => recget(a[0], 'feed_cursor', a[1]));
  reg('record.feed_cursor.upsert', (a) => recput(a[0], 'feed_cursor', a[1], a[2], a[3], 'upsert'));
  reg('record.list', (a) =>
    read(
      'records',
      { guild_id: a[0], kind: a[1] },
      ['id', 'data', 'revision', 'created_at', 'updated_at'],
      { created_at: -1 }
    )
  );
  reg('record.version_update', (a) =>
    update(
      'records',
      { ...id(a[0], a[1], a[2]), revision: a[5] },
      { $set: { data: parse(a[3]), actor: a[4], updated_at: now() }, $inc: { revision: 1 } },
      true
    )
  );
  reg('record.create', (a) => recput(a[0], a[1], a[2], a[3], a[4]));
  // Casual greeting has its own storage; one atomic setting per guild.
  reg('record.casual_welcome.enable', (a) => recput(a[0], 'casual_welcome', 'settings', a[1], a[2], 'revision'));
  reg('record.casual_welcome.disable', (a) =>
    update('records', id(a[0], 'casual_welcome', 'settings'),
      { $set: { 'data.enabled': false, actor: a[1], updated_at: now() }, $inc: { revision: 1 } })
  );
  reg('job.get', (a) => read('jobs', { guild_id: a[0], id: a[1] }, null, null, 1));
  reg('job.message.upsert', (a) =>
    jobUpsert(a[0], a[1], 'message', a[2], a[3], ['pending', 'paused'])
  );
  reg('record.version_delete', (a) =>
    remove('records', { ...id(a[0], a[1], a[2]), revision: a[3] }, true)
  );
  reg('job.cancel', (a) =>
    update(
      'jobs',
      { guild_id: a[0], id: a[1], status: { $in: ['pending', 'paused'] } },
      { $set: { status: 'cancelled' } }
    )
  );
  reg('config.get', (a) =>
    read('configurations', { guild_id: a[0], module: a[1] }, ['revision', 'value'], null, 1)
  );
  reg('config.upsert', (a) =>
    update(
      'configurations',
      { guild_id: a[0], module: a[1] },
      {
        $set: { revision: a[2], value: parse(a[3]), updated_at: now() },
        $setOnInsert: { guild_id: a[0], module: a[1] }
      },
      false,
      true
    )
  );
  reg('revision.create', (a) =>
    insert('revisions', {
      guild_id: a[0],
      module: a[1],
      revision: a[2],
      value: parse(a[3]),
      actor: a[4],
      created_at: now()
    })
  );
  reg('operation.create', (a) =>
    insert('operations', {
      id: a[0],
      guild_id: a[1],
      module: a[2],
      revision: a[3],
      kind: a[4],
      data: parse(a[5]),
      status: 'pending',
      attempts: 0,
      error: null,
      created_at: now(),
      updated_at: now()
    })
  );
  reg('cooldown.remaining', (a) => read('cooldowns', { guild_id: a[0], scope: a[1], subject: a[2] }, ['expires_at'], null, 1));
  reg('cooldown.claim', async (a) => {
    const f = { guild_id: a[0], scope: a[1], subject: a[2] };
    const existing = await c('cooldowns').findOne(f, options);
    if (existing && existing.expires_at > now()) {
      return result();
    }
    if (existing) {
      return update(
        'cooldowns',
        { ...f, expires_at: { $lte: now() } },
        { $set: { expires_at: after(a[3] * 1000) } },
        true
      );
    }
    return insert('cooldowns', { ...f, expires_at: after(a[3] * 1000) }, true);
  });
  reg('guild.ensure', (a) =>
    update(
      'guilds',
      { id: a[0] },
      {
        $set: { name: a[1], installed: true, updated_at: now() },
        $setOnInsert: { id: a[0], transaction_version: 0 }
      },
      false,
      true
    )
  );
  reg('audit.create', async (a) =>
    insert('audit_events', {
      id: await next('audit:' + a[0]),
      guild_id: a[0],
      actor: a[1],
      action: a[2],
      details: parse(a[3]),
      created_at: now()
    })
  );
  reg('operation.pending', () =>
    read('operations', { status: 'pending' }, null, { created_at: 1 }, 20)
  );
  reg('operation.supersede', (a) =>
    update('operations', { id: a[0] }, { $set: { status: 'superseded', updated_at: now() } })
  );
  reg('operation.applied', (a) =>
    update('operations', { id: a[0] }, { $set: { status: 'applied', updated_at: now() } })
  );
  reg('operation.failed', (a) =>
    update(
      'operations',
      { id: a[0] },
      { $set: { status: 'failed', error: a[1], updated_at: now() }, $inc: { attempts: 1 } }
    )
  );
  reg('job.pending', () =>
    read('jobs', { status: 'pending', due_at: { $lte: now() } }, null, { due_at: 1 }, 20)
  );
  reg('job.claim', (a) =>
    update('jobs', { id: a[0], status: 'pending', due_at:{$lte:now()} }, { $set: { status: 'running' } }, true)
  );
  reg('record.schedule.actor', (a) => recget(a[0], 'schedules', a[1]));
  reg('job.recur', (a) =>
    update(
      'jobs',
      { id: a[0], status: 'running' },
      { $set: { status: 'pending', due_at: a[1], error: null } }
    )
  );
  reg('job.applied', (a) => update('jobs', { id: a[0],status:'running' }, { $set: { status: 'applied' } }));
  reg('job.failed', (a) =>
    update('jobs', { id: a[0],status:'running' }, { $set: { status: 'failed', error: a[1] } })
  );
  reg('record.birthday.upsert', (a) => recput(a[0], 'birthday', a[1], a[2], a[1], 'upsert'));
  reg('guild.remove', (a) => update('guilds', { id: a[0] }, { $set: { installed: false } }));
  reg('record.command_settings.get', (a) => recget(a[0], 'command_settings', a[1]));
  reg('job.mark_interrupted', async () => {
    // Role timers are idempotent and verify entitlement/generation before applying.
    await c('jobs').updateMany({status:'running',kind:{$in:['temporary_role_panel','panel_role_expire','delayed_roles']}},{$set:{status:'pending',error:null}},options);
    const r = await c('jobs').updateMany(
      { status: 'running' },
      {
        $set: {
          status: 'unknown',
          error: 'Interrupted while running; inspect Discord before retry'
        }
      },
      options
    );
    return result([], r.modifiedCount);
  });
  reg('session.cleanup', () => remove('sessions', { expires_at: { $lte: now() } }, false, true));
  reg('oauth.cleanup', () => remove('oauth_states', { expires_at: { $lte: now() } }, false, true));
  reg('cooldown.cleanup', () => remove('cooldowns', { expires_at: { $lt: now() } }, false, true));
  reg('record.birthday.today', (a) =>
    read(
      'records',
      { guild_id: a[0], kind: 'birthday', 'data.month': a[1], 'data.day': a[2] },
      ['id'],
      null,
      100
    )
  );
  reg('session.get', (a) =>
    read('sessions', { id_hash: a[0], expires_at: { $gt: now() } }, ['user_data', 'csrf'], null, 1)
  );
  reg('oauth.create', (a) => insert('oauth_states', { id_hash: a[0], expires_at: after(600000) }));
  reg('oauth.consume', (a) =>
    remove('oauth_states', { id_hash: a[0], expires_at: { $gt: now() } }, true)
  );
  reg('session.delete', (a) => remove('sessions', { id_hash: a[0] }));
  reg('session.create', (a) =>
    insert('sessions', {
      id_hash: a[0],
      user_data: parse(a[1]),
      csrf: a[2],
      expires_at: after(28800000)
    })
  );
  reg('account.top100', (a) => totalAccounts(a[0], 100));
  reg('ledger.list', (a) =>
    read(
      'economy_ledger',
      { guild_id: a[0] },
      ['id', 'user_id', 'action', 'delta_wallet', 'delta_bank', 'actor', 'created_at'],
      { id: -1 },
      100
    )
  );
  reg('config.list', (a) =>
    read('configurations', { guild_id: a[0] }, ['module', 'revision', 'value'])
  );
  reg('operation.list', (a) =>
    read(
      'operations',
      { guild_id: a[0] },
      ['id', 'module', 'revision', 'status', 'error', 'updated_at'],
      { created_at: -1 },
      30
    )
  );
  reg('job.list', (a) =>
    read(
      'jobs',
      { guild_id: a[0] },
      ['id', 'kind', 'status', 'due_at', 'error'],
      { due_at: -1 },
      30
    )
  );
  reg('revision.list', (a) =>
    read(
      'revisions',
      { guild_id: a[0] },
      ['module', 'revision', 'actor', 'created_at'],
      { created_at: -1 },
      100
    )
  );
  reg('operation.get', (a) =>
    read(
      'operations',
      { guild_id: a[0], id: a[1] },
      ['id', 'module', 'revision', 'status', 'error', 'updated_at'],
      null,
      1
    )
  );
  reg('operation.retry', (a) =>
    update(
      'operations',
      { guild_id: a[0], id: a[1], status: 'failed' },
      { $set: { status: 'pending', error: null } },
      true
    )
  );
  reg('audit.cleanup', (a) => {
    if(!['audit_events','event_logs','log_rule_status'].includes(a[0]) || !a[1]?.guild_id) throw Error('Invalid cleanup scope');
    return remove(a[0],a[1],false,true);
  });
  reg('audit.list', (a) =>
    read(
      'audit_events',
      { guild_id: a[0] },
      ['id', 'actor', 'action', 'details', 'created_at'],
      { id: -1 },
      100
    )
  );
  reg('case.list', (a) => read('cases', { guild_id: a[0] }, null, { id: -1 }, 100));
  reg('record.backups.list', async (a) => {
    const r = await read(
      'records',
      { guild_id: a[0], kind: 'backups' },
      ['id', 'created_at', 'actor', 'data'],
      { created_at: -1 },
      100
    );
    return result(
      r.rows.map((x) => ({ id: x.id, created_at: x.created_at, actor: x.actor, name: x.data.name, roleCount:x.data.roles?.length??0, channelCount:x.data.channels?.length??0, format:x.data.format??1 }))
    );
  });
  reg('xp.top100', (a) =>
    read('xp_accounts', { guild_id: a[0] }, ['user_id', 'xp'], { xp: -1, user_id: 1 }, 100)
  );
  reg('record.command_settings.list', (a) =>
    read('records', { guild_id: a[0], kind: 'command_settings' }, ['id', 'data'])
  );
  reg('record.command_policy.upsert',(a)=>recput(a[0],'command_overrides',a[1],a[2],a[3],'revision'));
  reg('record.command_settings.upsert', (a) =>
    recput(a[0], 'command_settings', a[1], a[2], a[3], 'revision')
  );
  reg('health.ping', async () => {
    await db.command({ ping: 1 }, options);
    return result([{ ok: true }]);
  });
  return o;
}
