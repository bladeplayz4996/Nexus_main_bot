import { readFileSync } from 'node:fs';
import { makeBotInvite, resolveInvitePermissions } from '../../shared/discord_invite.js';

const { version: packageVersion } = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
);

// npm requires three-part SemVer; NEXUS displays the V-prefixed public release.
const version = 'V' + packageVersion;

// The only exposed environment values are explicitly public URLs and invite parameters.
export function httpsLink(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048)
    return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function publicConfig(env = process.env) {
  const clientId = /^\d{17,22}$/.test(env.DISCORD_CLIENT_ID || '')
    ? env.DISCORD_CLIENT_ID
    : null;
  const permissions = resolveInvitePermissions(env.BOT_INVITE_PERMISSIONS);
  let showcase=[];try{const rows=JSON.parse(env.PUBLIC_SHOWCASE_JSON||'[]');if(Array.isArray(rows))showcase=rows.slice(0,12).filter(x=>x&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=100).map(x=>({name:x.name,icon:httpsLink(x.icon),members:Number.isSafeInteger(x.members)&&x.members>=0?x.members:null}));}catch{}
  const defaultInvite = makeBotInvite(clientId, { permissions });
  return {
    version,
    inviteUrl: httpsLink(env.BOT_INVITE_URL) || defaultInvite,
    supportUrl: httpsLink(env.SUPPORT_SERVER_URL),
    termsUrl: httpsLink(env.TERMS_URL),
    privacyUrl: httpsLink(env.PRIVACY_URL),
    securityUrl: httpsLink(env.SECURITY_URL),
    featuresUrl: httpsLink(env.FEATURES_URL),
    invitePermissions: permissions,showcase,
  };
}
