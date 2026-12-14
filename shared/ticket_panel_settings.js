const msg=(content='',description='',color=0x9caf63)=>({content,embeds:description?[{description,color:'#'+color.toString(16).padStart(6,'0')}]:[]});
export const ticketButtonDefaults={
 close:{label:'Close',style:'danger',emoji:'🔒',enabled:true},claim:{label:'Claim',style:'primary',emoji:'',enabled:true},resolve:{label:'Resolve',style:'success',emoji:'✅',enabled:true},files:{label:'View files',style:'secondary',emoji:'📎',enabled:true},
 transcript:{label:'Transcript',style:'secondary',emoji:'',enabled:true},reopen:{label:'Reopen',style:'success',emoji:'🔓',enabled:true},delete:{label:'Delete',style:'danger',emoji:'',enabled:true},confirm:{label:'Confirm',style:'danger',emoji:'',enabled:true},cancel:{label:'Cancel',style:'secondary',emoji:'',enabled:true}
};
export function ticketDefaults(input={}){
 const legacy=input.panelRows===undefined&&!!input.name;
 return {...{
 name:'New panel', enabled:true,channel:'',category:'',closedCategory:'',supportRole:'',supportRoles:[],question:'How can we help?',questions:[],interface:'button',buttonStyle:'primary',emoji:'',description:'Private support',
 panelRows:[{type:'buttons',items:[{label:'Open ticket',style:'primary',emoji:'',target:'current',description:''}]}],modalEnabled:false,modalTitle:'Support request',
 message:msg('','Open a support ticket and our team will assist you.'),
 openingMessage:msg('Hello {user.mention}!','Tell us how we can help.'),
 ticketName:'ticket-{number}',maxOpen:1,inactiveHours:0,blacklistRoles:[],logChannel:'',transcriptDM:false,transcriptEnabled:false,transcriptChannel:'',
 askConfirmation:true,closeOnLeave:false,claiming:false,mentionStaffOnOpen:false,autoDeleteMinutes:0,
 supportMessage:msg('','This ticket is closed. Support staff can manage it below.'),
 confirmationMessage:msg('Are you sure you want to close this ticket?'),
 closingMessage:msg('','This ticket has been closed.',0xd8a860),
 reopenedMessage:msg('','This ticket has been reopened.',0x39b987),
 deleteMessage:msg('','This ticket will be deleted shortly.',0xe65a60),
 claimMessage:msg('','A support member has claimed this ticket.'),
 buttons:structuredClone(ticketButtonDefaults)
 },...input,...(legacy?{modalEnabled:true,claiming:true,panelRows:[{type:input.interface==='menu'?'menu':'buttons',items:[{label:input.name.slice(0,80),style:input.buttonStyle??'primary',emoji:input.emoji??'',target:'current',description:input.description??''}]}],transcriptEnabled:!!(input.transcriptDM||input.logChannel),transcriptChannel:input.logChannel??''}:{}),buttons:{...structuredClone(ticketButtonDefaults),...(input.name&&!input.buttons?.resolve?{resolve:{...ticketButtonDefaults.resolve,enabled:false}}:{}),...Object.fromEntries(Object.entries(input.buttons??{}).map(([k,v])=>[k,{...ticketButtonDefaults[k],...v}]))}};
}
export const ticketMessageKeys=['message','openingMessage','supportMessage','confirmationMessage','closingMessage','reopenedMessage','deleteMessage','claimMessage'];

export const countTicketComponents=rows=>rows.reduce((n,c)=>n+1+countTicketComponents(c.components??[])+(c.accessory?countTicketComponents([c.accessory]):0),0);
