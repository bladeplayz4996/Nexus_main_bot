// Shared panel behaviour used by validation, Discord components and the dashboard.
export const rolePanelModes = {
  normal: 'Normal',
  add: 'Add',
  remove: 'Remove',
  multi: 'Multiple',
  single: 'Single',
  unique: 'Unique',
  sticky: 'Sticky',
  binding: 'Binding'
};

export const rolePanelDescriptions = {
  normal: 'Toggle any number of role entries independently.',
  add: 'Select an option to add its roles without removing previous selections.',
  remove: 'Select an option to remove its roles.',
  multi: 'Toggle multiple entries, up to the configured selection limit.',
  single: 'One choice at a time. Choosing another replaces the previous choice.',
  unique: 'One choice at a time. Use Clear my selection (dropdown), toggle off the current button, or remove your reaction before choosing another.',
  sticky:
    'Claim roles without self-removal; eligible roles held when leaving are restored on rejoin.',
  binding: 'One permanent choice per panel. Members cannot switch or remove it themselves.'
};

export const rolePanelInterfaces = {
  reaction: 'Emoji Reaction',
  button: 'Button',
  menu: 'Dropdown Menu'
};

export const panelCapacity = (type) => (type === 'reaction' ? 20 : 25);

export function panelLimit(d, options) {
  if (['single', 'unique', 'binding'].includes(d.mode)) {
    return 1;
  }
  if (['normal', 'sticky', 'add', 'remove'].includes(d.mode)) {
    return Math.max(1, options.length);
  }
  return Math.max(1, Math.min(d.maxRoles ?? 2, options.length));
}

export function panelOptions(d, roles = []) {
  return d.options?.length
    ? d.options
    : [d.role1, d.role2, ...(d.extraRoles ?? [])].filter(Boolean).map((id, i) => ({
        name: roles.find((r) => r?.id === id)?.name ?? roles[i]?.name ?? id,
        roles: [id],
        label: roles.find((r) => r?.id === id)?.name ?? roles[i]?.name ?? id,
        style: 'primary',
        emoji: '',
        description: ''
      }));
}

// Reactions are add/remove events, buttons toggle, and menus submit complete choices.
export function planPanelSelection(d, options, previous, action) {
  const mode = d.mode ?? 'multi';
  const prior = [...new Set(previous)];
  const { index, selection, kind } = action;
  let desired;
  if (kind === 'menu') {
    desired = [...new Set(selection)];
  } else if (kind === 'remove') {
    desired = prior.filter((x) => x !== index);
  } else if (kind === 'toggle' && prior.includes(index)) {
    desired = prior.filter((x) => x !== index);
  } else {
    desired = mode === 'single' ? [index] : [...new Set([...prior, index])];
  }
  if (desired.some((x) => !Number.isInteger(x) || x < 0 || x >= options.length)) {
    throw new Error('Invalid role selection');
  }
  if (mode === 'binding' && prior.length) {
    if (desired.some((x) => !prior.includes(x))) {
      throw new Error('Your binding choice cannot be changed');
    }
    return prior;
  }
  if (mode === 'add') {
    desired = kind==='remove'?prior:[...new Set([...prior,...(kind==='toggle'?[index]:desired)])];
  }
  if (mode === 'sticky') {
    desired = [...new Set([...prior, ...desired])];
  }
  if (mode === 'unique' && prior.length && desired.some((x) => !prior.includes(x))) {
    throw new Error('Remove your current choice before selecting another');
  }
  if (desired.length > panelLimit(d, options)) {
    throw new Error('Role option limit reached');
  }
  if (d.removeOnToggle === false && prior.some((x) => !desired.includes(x))) {
    // Preserve the existing single-mode replacement behaviour.
    if (mode === 'single' && desired.length === 1) {
      return desired;
    }
    if (kind === 'remove') {
      return prior;
    }
    throw new Error('Role removal disabled');
  }
  return desired;
}
export function buttonOptionRows(options){
 const groups=new Map();
 options.forEach((entry,index)=>{const row=entry.row??Math.floor(index/5);if(!Number.isInteger(row)||row<0||row>4)throw new Error('Choose a button row from 1 to 5');const list=groups.get(row)??[];list.push({entry,index});if(list.length>5)throw new Error('A button row supports up to five options');groups.set(row,list);});
 return [...groups].sort(([a],[b])=>a-b).map(([,list])=>list);
}

// Entitlements are provenance, not proof that a role is still held. Sticky and
// Binding intentionally retain their prior claims; ordinary grants do not.
export function reconcilePanelOwnership(d,options,records,liveRoles,joinedTimestamp) {
  const current=new Set(options.flatMap(o=>o.roles)), owned=[], stale=[];
  const permanentClaim=['sticky','binding'].includes(d.mode);
  for(const record of records) {
    const r=record.data, stillHeld=liveRoles.has(r.role);
    if(!permanentClaim&&(!stillHeld||(r.joined!==undefined&&r.joined!==joinedTimestamp))){
      stale.push(record);continue;
    }
    if(current.has(r.role))owned.push(r.role);
  }
  const known=new Set(owned);
  const previous=options.flatMap((o,i)=>{
    if(['message','ephemeral'].includes(o.action)||!o.roles.length)return [];
    // Partial multi-role exclusive selections still count as a choice.
    const partial=['unique','single','binding'].includes(d.mode)||o.action==='random';
    return (partial?o.roles.some(r=>known.has(r)):o.roles.every(r=>known.has(r)))?[i]:[];
  });
  return {owned:[...known],stale,previous};
}
