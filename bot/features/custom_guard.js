import { config } from '../global_addons/config_service.js';
import { q } from '../global_addons/db.js';
import { matches } from './legendary_automation.js';
import { recordCase } from './automod_logs_feature.js';

import {securityAlert} from './security_alerts.js';

export async function customGuard(m) {
  const c = await config(m.guildId, 'custom_guard');
  if (!c.enabled || !m.member || m.member.permissions.has('ManageMessages')) {
    return false;
  }
  for (const row of (await q('record.list', [m.guildId, 'guard_rules'])).rows) {
    const d = row.data;
    if (
      (d.channel && d.channel !== m.channelId) ||
      d.exemptRoles.some((x) => m.member.roles.cache.has(x)) ||
      !matches(d, m.content)
    ) {
      continue;
    }
    let deleted=null,applied=null;
    if (d.action !== 'alert') deleted=m.deletable&&await m.delete().then(()=>true).catch(()=>false);
    if (d.action === 'timeout') applied=m.member.moderatable&&await m.member.timeout(d.timeout*1000,'Nexus rule: '+d.name.slice(0,80)).then(()=>true).catch(()=>false);
    const id = await recordCase(
      m.guild,
      m.author.id,
      m.client.user.id,
      'custom_guard',
      d.name.slice(0, 100)
    );
    await securityAlert(m.guild,c.channel,{module:'AutoMod',headline:'Custom rule triggered',member:m.member,reason:d.name,channel:m.channelId,content:m.content,caseId:id,details:{'Message deleted':deleted,'Action applied':applied}});
    return d.action !== 'alert';
  }
  return false;
}
