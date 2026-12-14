// Retry only known transient problems; do not hide invalid credentials, SQL or config.
import {setTimeout as sleep} from 'node:timers/promises';
const transient = new Set(['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH','EAI_AGAIN','ENOTFOUND','PROTOCOL_CONNECTION_LOST','ER_LOCK_WAIT_TIMEOUT','ER_LOCK_DEADLOCK','ER_LOCK_NOWAIT','ER_CON_COUNT_ERROR','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_SOCKET','TIDB_HTTP_429','TIDB_HTTP_500','TIDB_HTTP_502','TIDB_HTTP_503','TIDB_HTTP_504','TIDB_HTTP_ERROR','1205','1213','3572','RUNTIME_LEASE_BUSY']);
export function retryableStartup(error) {
  return /^TIDB_HTTP_5[0-9]{2}$/.test(String(error?.code)) || transient.has(String(error?.code)) || transient.has(String(error?.cause?.code)) ||
    ['TimeoutError','AbortError'].includes(error?.name);
}
export async function retryStartup(stage,task,{attempts=5,initialDelay=2000,maxDelay=30000,wait=sleep,report=console.warn}={}){
  for(let i=1;;i++){
    try{return await task();}
    catch(error){
      if(i>=attempts||!retryableStartup(error))throw error;
      const delay=Math.min(maxDelay,initialDelay*2**(i-1));
      report(JSON.stringify({scope:'startup.retry',stage,attempt:i,nextSeconds:delay/1000,code:String(error.code??error.name).replace(/[^A-Za-z0-9_-]/g,'').slice(0,48)}));
      await wait(delay);
    }
  }
}
// Never overlap renewals. A missed acknowledgement is not proof of losing the
// lease, but we must stop before the last confirmed expiry if DB remains down.
export function monitorLease(lease,{onLost,onError=()=>{},intervalMs=10000,safetyMs=5000,clock=Date.now}={}){
  let closed=false,busy=false,deadline,timer;
  function stop(){closed=true;clearInterval(timer);clearTimeout(deadline);}
  function lost(){if(closed)return;stop();onLost();}
  function arm(){clearTimeout(deadline);const left=lease.expiresAt-clock()-safetyMs;if(left<=0){lost();return;}deadline=setTimeout(lost,left);deadline.unref?.();}
  async function tick(){
    if(closed||busy)return;
    if(clock()>=lease.expiresAt-safetyMs){lost();return;}
    busy=true;
    try{const ok=await lease.renew();if(closed)return;if(!ok){lost();return;}arm();}
    catch(error){if(!closed)onError(error);}
    finally{busy=false;}
  }
  timer=setInterval(()=>void tick(),intervalMs);timer.unref?.();arm();
  return {stop,tick};
}
