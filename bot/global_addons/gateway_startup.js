import { Events } from 'discord.js';

// Never print raw Discord debug messages, HTTP bodies, tokens, or URLs.
// Translate known errors and gateway progress into a small, safe vocabulary.
const hints = {
  AUTHENTICATION_FAILED: 'Check DISCORD_TOKEN in the hosting environment; use the Bot token, not the client secret.',
  DISALLOWED_INTENTS: 'Enable the requested privileged intents in Discord Developer Portal, or correct the hosting intent flags.',
  INVALID_INTENTS: 'Check the gateway intent configuration.',
  NETWORK: 'Check outbound HTTPS to discord.com and secure WebSocket access to gateway.discord.gg on the host.',
  RATE_LIMITED: 'Discord is rate limiting connections. Avoid repeated redeploys and wait before restarting.',
  GATEWAY_TIMEOUT: 'No Discord READY event was received. Inspect the last gateway stage and the host network.',
  INVALID_SHARD: 'Check the application shard configuration.',
  SHARDING_REQUIRED: 'Discord requires sharding for this application.',
  INVALID_API_VERSION: 'Check the installed Discord library and gateway API version.',
  SESSION_INVALIDATED: 'Discord invalidated the session; a fresh connection is required.',
  LOGIN_FAILED: 'Check the Discord token, gateway access, and error code.'
};
const closeCodes = {4004:'AUTHENTICATION_FAILED',4010:'INVALID_SHARD',4011:'SHARDING_REQUIRED',4012:'INVALID_API_VERSION',4013:'INVALID_INTENTS',4014:'DISALLOWED_INTENTS'};
const networkCodes = new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE']);
export function gatewayFailure(error, closeCode) {
  const code=error?.code;
  const cause=error?.cause?.code;
  const status=error?.status??error?.statusCode;
  const message=String(error?.message??'');
  let reason=closeCodes[closeCode];
  if(!reason){
    if(code==='TokenInvalid'||status===401||/^(An invalid token was provided\.?|Authentication failed)$/i.test(message))reason='AUTHENTICATION_FAILED';
    else if(/^Used disallowed intents$/i.test(message))reason='DISALLOWED_INTENTS';
    else if(/^Used invalid intents$/i.test(message))reason='INVALID_INTENTS';
    else if(status===429)reason='RATE_LIMITED';
    else if(networkCodes.has(code)||networkCodes.has(cause)||/^(fetch failed|Opening handshake has timed out|WebSocket was closed before the connection was established)$/i.test(message))reason='NETWORK';
    else reason='LOGIN_FAILED';
  }
  return {reason,hint:hints[reason],...(Number.isInteger(closeCode)?{closeCode}:{}),...(Number.isInteger(status)&&status>=100&&status<=599?{status}:{}),...(networkCodes.has(code)?{networkCode:code}:networkCodes.has(cause)?{networkCode:cause}:{})};
}

export function gatewayDebugStage(message) {
  if(typeof message!=='string')return null;
  if(message==='Preparing to connect to the gateway...')return 'fetching_gateway_information';
  if(/^\[WS => Manager\] Fetched Gateway Information(?:\n|$)/.test(message))return 'gateway_information_received';
  if(/^\[WS => Shard \d+\] Connecting to /.test(message))return 'opening_websocket';
  if(/^\[WS => Shard \d+\] (?:Waiting for identify throttle|Identifying)(?:\n|$)/.test(message))return 'identifying';
  if(/^\[WS => Shard \d+\] Failed to connect to the gateway URL specified due to a network error$/.test(message))return 'network_retry';
  return null;
}

/**
 * Observe initial readiness and rely on discord.js for normal reconnects.
 * Failed initial login cannot be recovered by reusing a destroyed Client.
 * Ask the process owner to shut down cleanly and restart via its supervisor.
 */
export function startGateway(client, {token, onFatal, timeoutMs=180000, reportIntervalMs=30000, report=console.log} = {}) {
  let stage='starting', started=Date.now(), stopped=false, ready=false, fatal=false;
  const listeners=[];
  let timeout, progress;
  const emit=(event,details={})=>report(JSON.stringify({time:new Date().toISOString(),scope:'gateway.startup',event,...details}));
  const on=(event,handler)=>{client.on(event,handler);listeners.push([event,handler]);};
  const clearStartup=()=>{clearTimeout(timeout);clearInterval(progress);};
  const fail=(failure)=>{
    if(stopped||fatal)return;
    fatal=true;clearStartup();
    emit('failed',{stage,...failure});
    onFatal?.(failure);
  };
  const markReady=()=>{
    if(stopped||ready||fatal)return;
    ready=true;stage='ready';clearStartup();
    emit('ready',{elapsedSeconds:Math.round((Date.now()-started)/1000)});
  };
  on(Events.ClientReady,markReady);
  on(Events.Debug,message=>{
    const next=gatewayDebugStage(message);
    if(!ready&&!fatal&&!stopped&&next&&next!==stage){stage=next;emit('progress',{stage});}
  });
  on(Events.ShardError,(error,shardId)=>{
    if(!stopped&&!fatal)emit('shard_error',{shardId,...gatewayFailure(error)});
  });
  on(Events.ShardDisconnect,(event,shardId)=>{
    if(stopped||fatal)return;
    const failure=gatewayFailure(null,event?.code);
    emit('shard_disconnected',{shardId,...failure});
    // discord.js emits ShardDisconnect only for unrecoverable close codes.
    if(closeCodes[event?.code])fail(failure);
  });
  on(Events.ShardReconnecting,shardId=>{if(!stopped&&!fatal)emit('reconnecting',{shardId});});
  on(Events.ShardResume,shardId=>{if(!stopped&&!fatal)emit('resumed',{shardId});});
  on(Events.Invalidated,()=>fail({reason:'SESSION_INVALIDATED',hint:hints.SESSION_INVALIDATED}));
  const stop=()=>{stopped=true;clearStartup();for(const [event,fn] of listeners)client.off(event,fn);};
  if(!token){emit('disabled',{reason:'MISSING_TOKEN',hint:'Set DISCORD_TOKEN to enable the bot.'});return {stop};}
  emit('connecting',{timeoutSeconds:timeoutMs/1000});
  timeout=setTimeout(()=>{
    if(client.isReady())markReady();
    else fail({reason:'GATEWAY_TIMEOUT',hint:hints.GATEWAY_TIMEOUT});
  },timeoutMs);
  progress=setInterval(()=>{
    if(client.isReady())markReady();
    else emit('waiting',{stage,elapsedSeconds:Math.round((Date.now()-started)/1000)});
  },reportIntervalMs);
  timeout.unref?.();progress.unref?.();
  // The returned value from login is the token: deliberately never log it.
  Promise.resolve().then(()=>client.login(token)).then(()=>{if(client.isReady())markReady();}).catch(error=>fail(gatewayFailure(error)));
  return {stop};
}
