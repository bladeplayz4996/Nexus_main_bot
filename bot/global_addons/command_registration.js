// The registry is authoritative for NEXUS-managed commands only.
// Preserve unrelated commands; remove only known retired command names.
export function registrationPayload(command, guildScoped = false) {
  const { dm_permission, contexts, integration_types, ...body } = command;
  return {
    ...body,
    type: command.type ?? 1,
    default_member_permissions: command.default_member_permissions ?? null,
    ...(!guildScoped ? { integration_types: [0], contexts: [0] } : {})
  };
}

function key(command) {
  return (command.type ?? 1) + ':' + command.name;
}

// Compare only supported manifest properties, normalizing API defaults.
// Discord supplies localizations, IDs, version, and optional false flags.
function optionShape(option) {
  const shape = {
    type: option.type,
    name: option.name,
    description: option.description,
    required: option.required ?? false,
    autocomplete: option.autocomplete ?? false
  };
  for (const field of ['min_value', 'max_value', 'min_length', 'max_length', 'channel_types']) {
    if (option[field] != null) shape[field] = option[field];
  }
  if (option.choices?.length) {
    shape.choices = option.choices.map(({ name, value }) => ({ name, value }));
  }
  if (option.options?.length) shape.options = option.options.map(optionShape);
  return shape;
}

function commandShape(command, guildScoped) {
  return {
    type: command.type ?? 1,
    name: command.name,
    description: command.description ?? '',
    options: (command.options ?? []).map(optionShape),
    default_member_permissions: command.default_member_permissions ?? null,
    ...(!guildScoped ? {
      integration_types: command.integration_types ?? [],
      contexts: command.contexts ?? []
    } : {})
  };
}

function issue(stage, command, error) {
  // Only static command names and safe numeric/API codes; no request headers,
  // raw Discord responses, tokens, environment values or member data.
  const code = String(error?.code ?? 'ERROR');
  return {
    stage,
    ...(command ? { command } : {}),
    code: /^[A-Za-z0-9_-]{1,48}$/.test(code) ? code : 'ERROR',
    ...(Number.isInteger(error?.status) ? { status: error.status } : {})
  };
}

// The host may provide its own REST proxy. A client library's socket timeout
// does not necessarily cover queue waiting or a proxy that ignores abort.
function progressLog(event, details) {
  console.log(JSON.stringify({scope:'commands.registration.progress',event,...details}));
}
function stopError(error) {
  return error?.code === 'REGISTRATION_TIMEOUT' || error?.code === 'REGISTRATION_DEADLINE' ||
    error?.status === 429 || error?.code === 'AbortError' || error?.name === 'RateLimitError' ||
    error?.name === 'AbortError';
}
// The production bot receives only a GET-capable adapter. Caller options
// cannot turn this verification entry point into registration or deletion.
export function verifyCommands({rest,route,commands,contexts=[],guildScoped=false,requestTimeoutMs=30000,deadlineMs=90000,report=progressLog}) {
  const readOnlyRest=Object.freeze({get:(path,options)=>rest.get(path,options)});
  return syncCommands({rest:readOnlyRest,route,commands,contexts,guildScoped,requestTimeoutMs,deadlineMs,report,verifyOnly:true,allowCreate:false,allowInitialBulk:false,retired:[]});
}
export async function syncCommands({ rest, route, commands, contexts = [], retired = [], guildScoped = false, allowCreate = true, allowInitialBulk = true, verifyOnly = false,
  requestTimeoutMs = 30000, deadlineMs = 180000, report = progressLog }) {
  const expected = [...commands.map(c => c.manifest), ...contexts]
    .map(command => registrationPayload(command, guildScoped));
  const failures = [];
  let createAttempts = 0;
  let created = 0;
  let updated = 0;
  let retiredCount = 0;
  const expectedKeys = new Set(expected.map(key));
  const started = Date.now();
  const emit = (event, details={}) => { try { report(event, details); } catch {} };
  const request = async (method, stage, path, options={}, command) => {
    const remaining = deadlineMs - (Date.now() - started);
    if (remaining <= 0) throw Object.assign(Error('Registration deadline exceeded'),{code:'REGISTRATION_DEADLINE'});
    const controller = new AbortController();
    const limit = Math.min(requestTimeoutMs, remaining);
    let timer;
    emit('request', {stage, ...(command ? {command} : {}), timeoutSeconds:Math.ceil(limit/1000)});
    try {
      return await Promise.race([
        Promise.resolve().then(() => rest[method](path, {...options,signal:controller.signal})),
        new Promise((_, reject) => {
          timer=setTimeout(() => {
            const error=Object.assign(Error('Discord registration request timed out'),{code:'REGISTRATION_TIMEOUT'});
            reject(error);
            controller.abort();
          },limit);
        })
      ]);
    } finally { clearTimeout(timer); }
  };
  const failed = (stage, command, error) => {
    const problem=issue(stage,command,error);
    emit('failed',problem);
    return problem;
  };
  const stopped = (stage, command, error) => ({
    ok:false, expected:expected.length, registered:null, missingBefore,
    createAttempts, created, updated, retiredCount, failures:[...failures,failed(stage,command,error)], interrupted:true
  });
  let existing;
  let missingBefore;
  try {
    existing = await request('get','list',route);
    if (!Array.isArray(existing)) throw Error('Invalid command listing');
  } catch (error) {
    return { ok: false, expected: expected.length, registered: null, failures: [failed('list', null, error)] };
  }

  // A fresh application can register the entire manifest in one request.
  // Never bulk overwrite a non-empty application: keep unknown commands and
  // existing IDs/permission overrides. Fall back to isolated requests if the
  // initial bulk validation fails, so one malformed command cannot stop all.
  missingBefore = expected.filter(body => !existing.some(entry => key(entry) === key(body))).length;
  emit('listed',{existing:existing.length,expected:expected.length,missingBefore});
  if (verifyOnly) {
    // Startup may check the remote registry but must never mutate it.
    const live = new Map(existing.map(command => [key(command), command]));
    const missing = expected.filter(body => !live.has(key(body))).map(body => body.name);
    const mismatched = expected.filter(body => live.has(key(body)) &&
      JSON.stringify(commandShape(live.get(key(body)), guildScoped)) !== JSON.stringify(commandShape(body, guildScoped))).map(body => body.name);
    const registered = expected.length - missing.length;
    const ok = missing.length === 0 && mismatched.length === 0;
    emit('verified',{ok,registered,expected:expected.length,missing:missing.length,mismatched:mismatched.length});
    return {ok,registered,expected:expected.length,missing,mismatched,missingBefore,createAttempts:0,created:0,updated:0,retiredCount:0,failures:[],verifyOnly:true};
  }
  if (allowInitialBulk && allowCreate && existing.length === 0 && expected.length) {
    try {
      createAttempts += expected.length;
      await request('put','initial-bulk',route,{body:expected});
    } catch (error) {
      if(stopError(error))return stopped('initial-bulk',null,error);
      failures.push(failed('initial-bulk', null, error));
    }
    try {
      existing = await request('get','list-after-bulk',route);
      if (!Array.isArray(existing)) throw Error('Invalid command listing');
    } catch (error) {
      return { ok: false, expected: expected.length, registered: null,
        missingBefore, createAttempts, created, updated, retiredCount, failures: [...failures, failed('list-after-bulk', null, error)] };
    }
  }

  const known = new Map(existing.map(command => [key(command), command]));
  for (const entry of existing) {
    if ((entry.type ?? 1) !== 1 || !retired.includes(entry.name) || expectedKeys.has(key(entry))) continue;
    try {
      await request('delete','retire',route + '/' + entry.id,{},entry.name);
      known.delete(key(entry));
      retiredCount++;
    } catch (error) {
      if(stopError(error))return stopped('retire',entry.name,error);
      failures.push(failed('retire', entry.name, error));
    }
  }
  for (const body of expected) {
    const entry = known.get(key(body));
    if (entry && JSON.stringify(commandShape(entry, guildScoped)) === JSON.stringify(commandShape(body, guildScoped))) continue;
    if (!entry && !allowCreate) continue;
    try {
      if (entry) {
        await request('patch','update',route + '/' + entry.id,{body},body.name);
        updated++;
      } else {
        createAttempts++;
        await request('post','create',route,{body},body.name);
        created++;
      }
    } catch (error) {
      if(stopError(error))return stopped(entry?'update':'create',body.name,error);
      failures.push(failed(entry ? 'update' : 'create', body.name, error));
    }
  }
  try {
    const actual = await request('get','verify',route);
    if (!Array.isArray(actual)) throw Error('Invalid command listing');
    const live = new Map(actual.map(command => [key(command), command]));
    const registered = [...expectedKeys].filter(id => live.has(id)).length;
    const missing = expected.filter(command => !live.has(key(command))).map(command => command.name);
    const mismatched = expected.filter(body => {
      const entry = live.get(key(body));
      return entry && JSON.stringify(commandShape(entry, guildScoped)) !== JSON.stringify(commandShape(body, guildScoped));
    }).map(body => body.name);
    // A failed bulk request may have been fully recovered by the isolated path.
    const ok = registered === expected.length && !mismatched.length && failures.every(f => f.stage === 'initial-bulk');
    emit('verified',{ok,registered,expected:expected.length,missing:missing.length,mismatched:mismatched.length});
    return { ok, registered, expected: expected.length, missing, mismatched, failures,
      missingBefore, createAttempts, created, updated, retiredCount, repairDeferred: !allowCreate && missing.length > 0 };
  } catch (error) {
    return { ok: false, expected: expected.length, registered: null,
      missingBefore, createAttempts, created, updated, retiredCount, failures: [...failures, failed('verify', null, error)] };
  }
}
