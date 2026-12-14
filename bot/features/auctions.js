import { q, tx, audit, getDatabase } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { account } from './economy_shop_feature.js';
import { requireThat, reply, text, num } from '../commands/common.js';
import { randomUUID } from 'node:crypto';

async function get(query, g, k, id) {
  return (await query('record.get', [g, k, id])).rows[0];
}

async function write(query, g, k, id, d, actor, old) {
  if (old) {
    const r = await query('record.version_update', [
      g,
      k,
      id,
      JSON.stringify(d),
      actor,
      old.revision
    ]);
    requireThat(r.rowCount, 'Auction state changed');
  } else {
    await query('record.create', [g, k, id, JSON.stringify(d), actor]);
  }
}

async function credit(query, g, u, value) {
  if (!value) {
    return;
  }
  const r = await get(query, g, 'auction_credit', u);
  await write(query, g, 'auction_credit', u, { amount: (r?.data.amount ?? 0) + value }, u, r);
}

export async function settleAuction(g, id, actor = 'system') {
  return tx(async (query) => {
    await query('guild.transaction_lock', [g]);
    const r = await get(query, g, 'auction', id);
    if (!r || r.data.status !== 'open' || r.data.ends > Date.now()) {
      return false;
    }
    const d = r.data;
    if (d.bidder) {
      await query('inventory.add', [g, d.bidder, d.item]);
      await credit(query, g, d.seller, d.bid);
    } else {
      await query('inventory.add', [g, d.seller, d.item]);
    }
    await write(
      query,
      g,
      'auction',
      id,
      { ...d, status: 'settled', settledAt: Date.now() },
      actor,
      r
    );
    await audit(
      g,
      actor,
      'auction.settle',
      { id, winner: d.bidder ?? null, bid: d.bid ?? 0 },
      query
    );
    return true;
  });
}

export async function auctionTick(g) {
  const rows = await getDatabase()
    .collection('records')
    .find(
      { guild_id: g.id, kind: 'auction', 'data.status': 'open', 'data.ends': { $lte: Date.now() } },
      { projection: { id: 1 } }
    )
    .limit(50)
    .toArray();
  for (const r of rows) {
    await settleAuction(g.id, r.id, g.client.user.id);
  }
}

export async function auction(i, op) {
  const g = i.guildId,
    u = i.user.id,
    c = await config(g, 'economy');
  requireThat(
    c.enabled && ['list','cancel','claim','credits'].includes(op),
    'Auctions disabled'
  );
  const result = await tx(async (query) => {
    await query('guild.transaction_lock', [g]);
    const money = async (delta, action) => {
      const b = await account(query, g, u, c),
        w = b.wallet + delta;
      requireThat(w >= 0 && w <= c.walletCap, 'Insufficient wallet balance or capacity');
      await query('ledger.create', [g, u, action, delta, 0, u, i.id]);
      await query('account.update', [g, u, w, b.bank]);
    };
    if (op === 'credits' || op === 'claim') {
      const old = await get(query, g, 'auction_credit', u),
        amount = old?.data.amount ?? 0;
      if (op === 'credits') {
        return 'Auction settlement credits: ' + amount + ' ' + c.currency;
      }
      requireThat(amount > 0, 'No auction credits');
      const b = await account(query, g, u, c),
        v = Math.min(amount, c.walletCap - b.wallet);
      requireThat(v > 0, 'Wallet is full');
      await money(v, 'auction_claim');
      await write(query, g, 'auction_credit', u, { amount: amount - v }, u, old);
      return 'Claimed ' + v + ' ' + c.currency + '; remaining ' + (amount - v);
    }
    if (op === 'list') {
      const rows = (await query('record.list', [g, 'auction'])).rows.filter(
        (r) => r.data.status === 'open' && r.data.ends > Date.now()
      );
      return (
        rows
          .map(
            (r) =>
              r.id +
              ' · ' +
              r.data.item +
              ' · bid ' +
              (r.data.bid || r.data.minimum) +
              ' · ends <t:' +
              Math.floor(r.data.ends / 1000) +
              ':R>'
          )
          .join('\n')
          .slice(0, 1900) || 'No open auctions'
      );
    }
    if (op === 'create') {
      const item = text(i, 'item'),
        minimum = num(i, 'minimum'),
        hours = num(i, 'hours');
      const active = (await query('auction.active_count', [g, u])).rows[0].count;
      requireThat(active < 5, 'Maximum five active auctions');
      requireThat((await query('inventory.consume', [g, u, item])).rowCount, 'Item not owned');
      const id = randomUUID();
      await write(
        query,
        g,
        'auction',
        id,
        {
          seller: u,
          item,
          minimum,
          bid: 0,
          bidder: null,
          ends: Date.now() + hours * 3600000,
          status: 'open'
        },
        u,
        null
      );
      await audit(g, u, 'auction.create', { id, item, minimum }, query);
      return 'Auction created ' + id + '; item held in escrow.';
    }
    const id = text(i, 'id'),
      r = await get(query, g, 'auction', id);
    requireThat(r && r.data.status === 'open' && r.data.ends > Date.now(), 'Auction unavailable');
    const d = r.data;
    if (op === 'cancel') {
      requireThat(d.seller === u && !d.bidder, 'Only seller may cancel an auction without bids');
      await query('inventory.add', [g, u, d.item]);
      await write(query, g, 'auction', id, { ...d, status: 'cancelled' }, u, r);
      return 'Auction cancelled; item returned';
    }
    const amount = num(i, 'amount');
    requireThat(
      d.seller !== u && amount >= d.minimum && amount > d.bid,
      'Bid must exceed current bid and meet minimum'
    );
    await money(-(amount - (d.bidder === u ? d.bid : 0)), 'auction_bid');
    if (d.bidder && d.bidder !== u) {
      await credit(query, g, d.bidder, d.bid);
    }
    await write(query, g, 'auction', id, { ...d, bid: amount, bidder: u }, u, r);
    await audit(g, u, 'auction.bid', { id, amount }, query);
    return 'Bid placed. Outbid escrow becomes claimable auction credits.';
  });
  return reply(i, result);
}
