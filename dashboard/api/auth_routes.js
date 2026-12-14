import {permissionScope,recordCommandGrant,clearCommandGrant} from './command_permission_auth.js';
import { Router } from 'express';
import { q } from '../../bot/global_addons/db.js';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { AppError } from '../../bot/global_addons/error_logger.js';

const base = () => new URL(process.env.PUBLIC_URL ?? 'http://localhost:3000');

const redirectUri = () => {
  const u = new URL(process.env.DISCORD_REDIRECT_URI || '/auth/callback', base());
  if (
    u.origin !== base().origin ||
    !['/auth/callback', '/api/auth/callback'].includes(u.pathname) ||
    u.search ||
    u.hash ||
    u.username ||
    u.password
  ) {
    throw new AppError('Invalid Discord redirect URI configuration', 503);
  }
  return u.href;
};

const token = () => randomBytes(32).toString('hex');

const hash = (s) => createHash('sha256').update(s).digest('hex');

const validToken = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

// Each login has a separate browser-bound secret. A second login tab cannot
// overwrite the first tab's state, and a copied authorization URL is not enough.
const flowCookie = (state) =>
  (base().protocol === 'https:' ? '__Host-' : '') + 'nx_oauth_' + state;

export const safeReturnPath=value=>typeof value==='string'&&/^\/(?:guilds\/(?:\d{17,22}|compare)|forms\/\d{17,22}\/[a-f0-9-]{36}(?:\/submissions)?|commands|features|status|help|owner)?$/.test(value)?value:'/';
const returnCookie=state=>(base().protocol==='https:'?'__Host-':'')+'nx_return_'+state;

const flowHash = (state, secret) => hash(state + ':' + secret);

function authFailure(res, reason) {
  const messages = {
    missing: 'Your browser did not return the login cookie. Start again and finish authorization in the same browser and tab; allow cookies for this website.',
    expired: 'This sign-in attempt expired or was already used. Start a new login instead of refreshing the callback page.',
    denied: 'Discord authorization was cancelled or denied. Start a new sign-in if you want to continue.',
    invalid: 'The sign-in request is incomplete or invalid. Return to the dashboard and start a new login.'
  };
  console.warn(JSON.stringify({ scope: 'oauth.callback', reason }));
  return res.status(400).type('html').send(
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>NEXUS — Sign-in retry</title></head>' +
    '<body style="background:#07101f;color:#f0f6ff;font:16px system-ui;padding:28px">' +
    '<main style="max-width:540px;margin:60px auto"><h1>Sign-in could not finish</h1><p>' +
    messages[reason] + '</p><p><a style="color:#82c0ff" href="/auth/login">Try signing in again</a>' +
    ' &nbsp;·&nbsp; <a style="color:#82c0ff" href="/">Return to dashboard</a></p></main></body></html>'
  );
}

const cookies = (req) =>
  Object.fromEntries(
    (req.headers.cookie ?? '')
      .split(';')
      .map((x) => x.trim().split('='))
      .filter((x) => x.length === 2)
  );

const cookie = (res, key, v, age) =>
  res.append(
    'Set-Cookie',
    key +
      '=' +
      v +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
      age +
      (base().protocol === 'https:' ? '; Secure' : '')
  );

const equal = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function discord(path, options) {
  const res = await fetch('https://discord.com/api/v10' + path, {
    ...options,
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) {
    throw new AppError('Discord OAuth request failed', 502);
  }
  return res.json();
}

const pendingSessionReads=new Map();
export async function session(req, res, next) {
  const sid = cookies(req).nx_session;
  if (sid && /^[a-f0-9]{64}$/.test(sid)) {
    const key=hash(sid);
    // Coalesce concurrent dashboard reads; do not retain a cached session.
    let pending=pendingSessionReads.get(key);
    if(!pending||req.method!=='GET'){
      pending=q('session.get',[key]);
      if(req.method==='GET'){pendingSessionReads.set(key,pending);pending.then(()=>pendingSessionReads.delete(key),()=>pendingSessionReads.delete(key));}
    }
    req.session=(await pending).rows[0];
    req.sid = sid;
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.session) {
    throw new AppError('Sign in with Discord', 401);
  }
  next();
}

export function csrf(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (
      !req.session ||
      !equal(req.session.csrf, req.get('x-csrf-token')) ||
      req.get('origin') !== base().origin
    ) {
      throw new AppError('Invalid request origin or CSRF token', 403);
    }
  }
  next();
}

export const auth = Router();

// Prevent caching/reusing redirects and avoid leaking authorization parameters
// through referrer headers. This runs for both supported callback paths.
auth.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  res.set('Pragma', 'no-cache');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

auth.get('/login', async (req, res) => {
  if (!process.env.DISCORD_CLIENT_ID || !process.env.DISCORD_CLIENT_SECRET) {
    throw new AppError('Discord OAuth is not configured', 503);
  }
  const redirect = redirectUri();
  const state = token();
  const secret = token();
  await q('oauth.create', [flowHash(state, secret)]);
  // Bound outstanding cookies without clearing a different pending login on callback.
  const previous = Object.keys(cookies(req)).filter((key) =>
    /^(?:__Host-)?nx_oauth_[a-f0-9]{64}$/.test(key)
  );
  for (const key of previous.slice(0, Math.max(0, previous.length - 4))) {
    cookie(res, key, '', 0);
    cookie(res,returnCookie(key.split('_').at(-1)),'',0);
  }
  cookie(res, flowCookie(state), secret, 600);
  cookie(res,returnCookie(state),encodeURIComponent(safeReturnPath(req.query.return)),600);
  res.redirect(
    'https://discord.com/oauth2/authorize?' +
      new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        redirect_uri: redirect,
        response_type: 'code',
        scope: 'identify guilds'+(req.query.permissions==='commands'&&req.session?' '+permissionScope:''),
        state
      })
  );
});

auth.get('/callback', async (req, res) => {
  const state = req.query.state;
  const code = req.query.code;
  if (!validToken(state)) return authFailure(res, 'invalid');

  const key = flowCookie(state);
  const secret = cookies(req)[key];
  if (!validToken(secret)) return authFailure(res, 'missing');

  // Only clear the matching attempt's cookie. MySQL consumes the binding
  // exactly once before the provider exchange (replay and CSRF protection).
  cookie(res, key, '', 0);
  const rawReturn=cookies(req)[returnCookie(state)];
  let destination='/';try{destination=safeReturnPath(decodeURIComponent(rawReturn??'/'));}catch{}
  cookie(res,returnCookie(state),'',0);
  if (!(await q('oauth.consume', [flowHash(state, secret)])).rowCount) {
    return authFailure(res, 'expired');
  }
  if (typeof req.query.error === 'string') return authFailure(res, 'denied');
  if (typeof code !== 'string' || !code || code.length > 2048) {
    return authFailure(res, 'invalid');
  }
  const r = await discord('/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID,
      client_secret: process.env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri()
    })
  });
  const headers = { Authorization: 'Bearer ' + r.access_token };
  const [u, gs] = await Promise.all([
    discord('/users/@me', { headers }),
    discord('/users/@me/guilds', { headers })
  ]);
  const sid = token(),
    csrf = token();
  const oldSid = cookies(req).nx_session;
  if (oldSid) {
    await q('session.delete', [hash(oldSid)]);clearCommandGrant(oldSid);
  }
  await q('session.create', [
    hash(sid),
    JSON.stringify({
      id: u.id,
      username: u.username,
      avatar: u.avatar,
      guilds: gs.map((g) => ({
        id: g.id,
        name: g.name,
        icon: g.icon,
        owner: g.owner,
        permissions: g.permissions
      }))
    }),
    csrf
  ]);
  recordCommandGrant(sid,u.id,r);
  cookie(res, 'nx_session', sid, 28800);
  res.redirect(destination);
});

auth.post('/logout', requireAuth, csrf, async (req, res) => {
  await q('session.delete', [hash(req.sid)]);clearCommandGrant(req.sid);
  cookie(res, 'nx_session', '', 0);
  res.json({ ok: true });
});
