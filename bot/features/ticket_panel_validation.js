import {ticketDefaults,ticketMessageKeys,ticketButtonDefaults,countTicketComponents} from '../../shared/ticket_panel_settings.js';
import {validateTemplate} from '../global_addons/embed_renderer.js';
import {builderInteractive} from '../global_addons/builder_actions.js';
import {AppError} from '../global_addons/error_logger.js';
export function validateTicketPanel(g,input){
 const d=ticketDefaults(input),fail=m=>{throw new AppError(m)},str=(v,max,min=0)=>typeof v==='string'&&v.length<=max&&v.trim().length>=min;
 if(!str(d.name,100,1)||![0,5].includes(g.channels.cache.get(d.channel)?.type))fail('Choose a panel name and text channel');
 for(const k of ['category','closedCategory'])if(d[k]&&g.channels.cache.get(d[k])?.type!==4)fail('Choose a valid category');
 for(const k of ['logChannel','transcriptChannel'])if(d[k]&&![0,5].includes(g.channels.cache.get(d[k])?.type))fail('Choose a valid log or transcript channel');
 if(d.transcriptEnabled&&d.transcriptChannel&&g.channels.cache.get(d.transcriptChannel)?.permissionOverwrites?.cache && !g.channels.cache.get(d.transcriptChannel).permissionOverwrites.cache.get(g.id)?.deny.has(1024n))fail('Choose an explicitly private transcript channel');
 if(d.transcriptEnabled&&!d.transcriptChannel&&!d.transcriptDM)fail('Choose a private transcript destination or opener DM');
 for(const k of ['supportRoles','blacklistRoles'])if(!Array.isArray(d[k])||d[k].length>10||new Set(d[k]).size!==d[k].length||d[k].some(id=>id===g.id||!g.roles.cache.has(id)))fail('Choose up to ten distinct server roles');
 if(d.supportRole&&(!g.roles.cache.has(d.supportRole)||d.supportRole===g.id))fail('Invalid support role');
 for(const k of ['enabled','modalEnabled','askConfirmation','closeOnLeave','claiming','transcriptEnabled','transcriptDM','mentionStaffOnOpen'])if(typeof d[k]!=='boolean')fail('Invalid '+k);
 if(!Number.isInteger(d.autoDeleteMinutes)||d.autoDeleteMinutes<0||d.autoDeleteMinutes>43200)fail('Auto-delete must be 0–43200 minutes');
 if(!Number.isInteger(d.maxOpen)||d.maxOpen<1||d.maxOpen>10||!Number.isInteger(d.inactiveHours)||d.inactiveHours<0||d.inactiveHours>720)fail('Invalid ticket limit or inactivity duration');
 if(!str(d.ticketName,100,1)||!str(d.modalTitle,45,1)||!str(d.question,45,d.modalEnabled?1:0)||!Array.isArray(d.questions)||d.questions.length>4||d.questions.some(q=>!str(q.label,45,1)||typeof q.required!=='boolean'))fail('Invalid modal fields');
 const button=b=>b&&str(b.label,80,1)&&['primary','secondary','success','danger'].includes(b.style)&&str(b.emoji,100)&&(!/^<a?:/.test(b.emoji)||g.emojis?.cache?.has(b.emoji.match(/:(\d{17,22})>$/)?.[1]));
 if(!Array.isArray(d.panelRows)||d.panelRows.length<1||d.panelRows.length>5||d.panelRows.some(r=>!['buttons','menu'].includes(r.type)||!Array.isArray(r.items)||!r.items.length||r.items.length>(r.type==='buttons'?5:25)||r.items.some(b=>!button(b)||!str(b.description,100)||!(b.target==='current'||/^[a-f0-9-]{36}$/.test(b.target)))))fail('Invalid panel action rows');
 if(d.askConfirmation&&(!d.buttons.confirm.enabled||!d.buttons.cancel.enabled))fail('Close confirmation requires both Confirm and Cancel buttons');
 if(Object.keys(d.buttons).some(k=>!Object.hasOwn(ticketButtonDefaults,k))||Object.values(d.buttons).some(b=>!button(b)||typeof b.enabled!=='boolean'))fail('Invalid control button');
 for(const key of ticketMessageKeys){const p=validateTemplate(d[key]);if(builderInteractive(p.components??[]))fail('Use the ticket action rows and ticket controls for interactive buttons');const limit=p.flags===32768?40:5;const native=p.flags===32768;const extra=key==='message'?(native?d.panelRows.reduce((n,r)=>n+1+(r.type==='buttons'?r.items.length:1),0):d.panelRows.length):(native?(key==='openingMessage'||key==='reopenedMessage'?5:4):1);if((native?countTicketComponents(p.components??[]):(p.components?.length??0))+extra>limit)fail('Too many message components');}
 return d;
}
