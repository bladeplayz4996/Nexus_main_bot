export function commandPaths(commands) {
  const out = [];
  for (const c of commands) {
    out.push({ ...c.manifest, name: c.name, category:c.category });
    function visit(opts, path) {
      for (const o of opts) {
        if (o.type === 1) {
          out.push({
            name: path + '.' + o.name,
            description: o.description,
            category:c.category,
            options: o.options ?? []
          });
        } else if (o.type === 2) {
          visit(o.options ?? [], path + '.' + o.name);
        }
      }
    }
    visit(c.options ?? [], c.name);
  }
  return out;
}

export function commandArgumentPaths(commands) {
  return commandPaths(commands).flatMap(c=>(c.options??[]).filter(o=>![1,2].includes(o.type)).map(o=>c.name+'.'+o.name));
}

export function protectedCommand(name) {
  return (
    [
      'help',
      'backup',
      'server',
      'settings',
      'privacy',
      'server.status',
      'server.setup',
      'server.rescue-issue',
      'server.rescue-use'
    ].includes(name) ||
    name.startsWith('settings.') ||
    name.startsWith('privacy.')
  );
}

export function interactionPath(i) {
  const group = i.options.getSubcommandGroup(false),
    sub = i.options.getSubcommand(false);
  return [i.commandName, group, sub].filter(Boolean).join('.');
}

export function dashboardCommandManifest(command) {
  return {
    ...command.manifest,
    category: command.category,
    ...(command.name === 'auto' ? { description: 'Set up automatic friendly roasts for your server.', options: (command.options ?? []).filter(option => option.name !== 'wlcm') } : {})
  };
}

export function dashboardCommandPaths(commands) {
  return commandPaths(commands).filter(command => !command.name.startsWith('auto.wlcm.')).map(command =>
    command.name === 'auto' ? { ...command, description: 'Set up automatic friendly roasts for your server.', options: (command.options ?? []).filter(option => option.name !== 'wlcm') } : command
  );
}
