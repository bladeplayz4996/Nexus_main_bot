import NxSelect from './nx_select.jsx';
import React from 'react';
export default function DeliveryPicker({value,onChange,disabled=false}){
 const v=value??{}, change=(key,val)=>onChange({...v,[key]:val});
 return <div className="field"><label className="field">Delivery method<NxSelect disabled={disabled} value={v.delivery??'bot'} onChange={e=>change('delivery',e.target.value)}><option value="bot">Nexus bot</option><option value="webhook">Bot webhook</option><option value="custom_webhook">Custom webhook</option></NxSelect></label>
 {v.delivery==='webhook'&&<small className="muted">Nexus creates or reuses its own webhook in the selected channel with its name and avatar.</small>}
 {v.delivery==='custom_webhook'&&<label className="field">Discord webhook URL<input type="password" autoComplete="new-password" placeholder={v.webhookUrl?.startsWith('nxwh1:')?'Saved securely · enter a replacement URL':'https://discord.com/api/webhooks/…'} value={v.webhookUrl?.startsWith('nxwh1:')?'':v.webhookUrl??''} onChange={e=>change('webhookUrl',e.target.value)}/><small className="muted">Must belong to the selected channel. Manage Webhooks is required.</small></label>}</div>
}
