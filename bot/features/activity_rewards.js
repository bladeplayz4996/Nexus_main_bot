import { perkBonus } from './shop_perks.js';
import { createHash } from 'node:crypto';
import { tx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { record,saveProfile,changeWallet } from './gameplay_store.js';
const day=()=>new Date().toISOString().slice(0,10);
const yesterday=()=>new Date(Date.now()-86400000).toISOString().slice(0,10);
export async function streak(q,g,u,c,kind,reference,e=undefined){
  const old=await record(q,g,'economy_streak',u),p={...old?.data},s=p[kind]??{days:0,last:''};
  if(s.last===day())return {days:s.days,bonus:0,box:false};
  s.days=s.last===yesterday()?s.days+1:1;s.last=day();p[kind]=s;
  const milestone=e?.streakMilestone??7,reward=e?.streakBonus??25;
  let bonus=0,box=false;
  if(s.days%milestone===0){bonus=await changeWallet(q,g,u,c,reward,'streak_'+kind,reference+':streak',{clamp:true});/* Companion loot reward paused; existing boxes remain archived. */}
  await saveProfile(q,g,'economy_streak',u,old,p);return {days:s.days,bonus,box};
}
export async function activityCoins(g,u,kind,reference,amount,seconds,info={}){
  const c=await config(g,'economy');if(!c.enabled||!amount)return;
  const e=await config(g,'earning');
  return tx(async q=>{
    await q('guild.transaction_lock',[g]);
    const old=await record(q,g,'activity_reward',u),p={...old?.data},now=Date.now(),s=p[kind]??{};
    if(s.date!==day()){s.date=day();s.earned=0;}
    const limit=kind==='chat'?c.chatDailyCap:kind==='command'?c.commandDailyCap:c.voiceDailyCap;
    if(kind==='chat'){
      const hash=createHash('sha256').update((info.content??'').toLowerCase().replace(/\s+/g,' ').trim()).digest('hex');
      if(s.lastRef===reference||(s.recent??[]).some(x=>x.hash===hash&&now-x.at<300000)||now-(s.last??0)<seconds*1000)return;
      s.recent=[...(s.recent??[]).filter(x=>now-x.at<300000),{hash,at:now}].slice(-10);
    }else if(kind==='command'){
      if(s.lastRef===reference||now-(s.last??0)<seconds*1000)return;
    }else{
      if(s.lastRef===reference)return;
      const previous=s.sample??0;
      s.sample=now;s.lastRef=reference;
      if(previous&&now-previous<=90000&&s.channel===info.channel)s.progress=(s.progress??0)+Math.min(60,Math.floor((now-previous)/1000));
      else s.progress=0;
      s.channel=info.channel;
      if(s.progress<seconds){p[kind]=s;await saveProfile(q,g,'activity_reward',u,old,p);return;}
      s.progress-=seconds;
    }
    const remaining=Math.max(0,limit-(s.earned??0));
    const target=remaining?Math.min(amount+await perkBonus(q,g,u,kind,amount),remaining):0;
    const earned=await changeWallet(q,g,u,c,target,kind+'_coins',reference,{clamp:true});
    s.earned=(s.earned??0)+earned;s.last=now;s.lastRef=reference;p[kind]=s;
    await saveProfile(q,g,'activity_reward',u,old,p);
    if(earned&&kind!=='command')await streak(q,g,u,c,kind,reference,e);
  });
}
