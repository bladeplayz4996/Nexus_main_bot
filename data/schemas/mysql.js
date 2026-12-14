// Logical MySQL tables and unique-key definitions. Snowflakes remain strings.
// SQL tables are created before transactions; no destructive migrations.
const unique = (keys) => ({ keys, options: { unique: true } });

const idx = (keys, options = {}) => ({ keys, options });

export const schema = {
  guilds: [unique({ id: 1 })],
  dashboard_access: [unique({ guild_id: 1 })],
  configurations: [unique({ guild_id: 1, module: 1 })],
  revisions: [
    unique({ guild_id: 1, module: 1, revision: 1 }),
    idx({ guild_id: 1, created_at: -1 })
  ],
  audit_events: [unique({ guild_id: 1, id: 1 }), idx({ guild_id: 1, created_at: -1 })],
  sessions: [unique({ id_hash: 1 }), idx({ expires_at: 1 }, { expireAfterSeconds: 0 })],
  oauth_states: [unique({ id_hash: 1 }), idx({ expires_at: 1 }, { expireAfterSeconds: 0 })],
  operations: [
    unique({ id: 1 }),
    idx({ status: 1, created_at: 1 }),
    idx({ guild_id: 1, created_at: -1 })
  ],
  records: [
    unique({ guild_id: 1, kind: 1, id: 1 }),
    idx({ guild_id: 1, kind: 1, created_at: -1 }),
    idx({ guild_id: 1, kind: 1, actor: 1, created_at: -1 })
  ],
  voice_xp_accounts: [unique({guild_id:1,user_id:1}),idx({guild_id:1,xp:-1})],
  xp_accounts: [unique({ guild_id: 1, user_id: 1 }), idx({ guild_id: 1, xp: -1 })],
  economy_accounts: [unique({ guild_id: 1, user_id: 1 })],
  economy_ledger: [
    unique({ guild_id: 1, user_id: 1, reference: 1 }),
    unique({ guild_id: 1, id: 1 })
  ],
  cooldowns: [
    unique({ guild_id: 1, scope: 1, subject: 1 }),
    idx({ expires_at: 1 }, { expireAfterSeconds: 0 })
  ],
  jobs: [unique({ id: 1 }), idx({ status: 1, due_at: 1 }), idx({ guild_id: 1, due_at: -1 })],
  cases: [
    unique({ guild_id: 1, id: 1 }),
    idx({ guild_id: 1, target: 1, kind: 1, active: 1, id: -1 })
  ],
  inventory: [unique({ guild_id: 1, user_id: 1, item_id: 1 })],
  xp_periods: [
    unique({ guild_id: 1, user_id: 1, kind: 1, period: 1 }),
    idx({ guild_id: 1, kind: 1, period: 1, xp: -1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  voice_xp_ticks: [
    unique({ guild_id: 1, user_id: 1, minute: 1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  case_material: [
    unique({ guild_id: 1, id: 1 }),
    idx({ guild_id: 1, case: 1, createdAt: -1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  event_logs: [idx({ guild_id: 1, createdAt: -1 }), idx({ expires: 1 }, { expireAfterSeconds: 0 })],
  translation_preferences: [unique({user_id:1})],
  social_preferences: [unique({ guild_id: 1, user_id: 1 })],
  relationships: [
    unique({ guild_id: 1, id: 1 }),
    idx({ guild_id: 1, status: 1, members: 1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  security_admissions: [unique({guild_id:1,user_id:1}),idx({guild_id:1,status:1,expires:1}),idx({guild_id:1,status:1,extraDue:1})],
  verification_challenges: [
    unique({ guild_id: 1, user_id: 1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  raid_observations:[unique({guild_id:1,user_id:1,joined:1}),idx({expires:1},{expireAfterSeconds:0})],
  raid_incidents:[unique({guild_id:1,id:1}),idx({guild_id:1,status:1})],
  lockdown_changes:[unique({guild_id:1,mode:1,target:1,subject:1})],
  lockdown_modes:[unique({guild_id:1,mode:1})],
  lockdown_channels: [unique({ guild_id: 1, channel: 1 })],
  counting_state: [unique({ guild_id: 1 })],
  support_tickets: [
    unique({ guild_id: 1, id: 1 }),
    idx(
      { guild_id: 1, channel: 1 },
      { unique: true, partialFilterExpression: { channel: { $exists: true } } }
    ),
    idx({ guild_id: 1, opener: 1, status: 1 }),
    idx({ guild_id: 1, status: 1, lastActivity: 1 })
  ],
  ticket_deployments: [unique({ guild_id: 1, id: 1 })],
  arcade_sessions: [unique({ guild_id: 1, id: 1 }), idx({ expires: 1 }, { expireAfterSeconds: 0 })],
  legendary_games: [
    unique({ guild_id: 1, id: 1 }),
    idx({ guild_id: 1, user_id: 1, 'state.game': 1, 'state.status': 1, startedAt: -1 }),
    idx(
      { guild_id: 1, user_id: 1, daily: 1 },
      { unique: true, partialFilterExpression: { daily: { $exists: true } } }
    ),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  legendary_scores: [
    unique({ guild_id: 1, user_id: 1, game: 1 }),
    idx({ guild_id: 1, game: 1, wins: -1 })
  ],
  reputation: [unique({ guild_id: 1, from: 1, to: 1 }), idx({ guild_id: 1, to: 1 })],
  action_suppressions: [
    unique({ guild_id: 1, user: 1, event: 1, role: 1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  log_rule_status: [unique({ guild_id: 1, id: 1 })],
  love_stats: [unique({guild_id:1})],
  feed_subscription_status: [unique({ guild_id: 1, id: 1 })],
  heat_accounts: [unique({ guild_id: 1, user_id: 1 }), idx({ expires: 1 }, { expireAfterSeconds: 0 })],
  heat_events: [unique({ guild_id: 1, message_id: 1 }), idx({ expires: 1 }, { expireAfterSeconds: 0 }), idx({ guild_id: 1, createdAt: -1 })],
  invite_joins: [unique({ guild_id: 1, user_id: 1, joinedAt: 1 }), idx({ guild_id: 1, user_id: 1, leftAt: 1 }), idx({ guild_id: 1, joinedAt: -1 }), idx({ guild_id: 1, inviter: 1, joinedAt: -1 })],
  warning_actions: [unique({ guild_id: 1, user: 1, case: 1, rule: 1 }), idx({ guild_id: 1, createdAt: -1 })],
  honeypot_catches: [unique({guild_id:1,user_id:1})],
  honeypot_deployments: [unique({ guild_id: 1, id: 1 })],
  activity_member_counts:[unique({guild_id:1,hour:1}),idx({guild_id:1,hour:1}),idx({expires:1},{expireAfterSeconds:0})],
  activity_metrics: [
    unique({ guild_id: 1, kind: 1, hour: 1, user: 1, channel: 1 }),
    idx({ guild_id: 1, hour: 1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  activity_voice_ticks: [
    unique({ guild_id: 1, user: 1, slot: 1 }),
    idx({ expires: 1 }, { expireAfterSeconds: 0 })
  ],
  counter_deployments: [unique({ guild_id: 1, id: 1 })],
  image_categories: [unique({guild_id:1,id:1})],
  image_library: [unique({ guild_id: 1, id: 1 }), idx({ guild_id: 1, createdAt: -1 })],
  personal_rank_cards: [unique({guild_id:1,user_id:1})],
  personal_rank_images: [unique({user_id:1,id:1})],
  global_settings: [],
  sequences: [],
  runtime_leases: [],
  legacy_gameplay_configs: [],
  legacy_import_archive: [],
  migrations: [unique({ version: 1 })]
};

