import {parseDuration} from '../../shared/durations.js';
export function durationSeconds(raw){return parseDuration(raw,{min:1,max:2592000})??0;}
export function panelDuration(raw){return parseDuration(raw,{units:['d','h'],min:3600,max:2592000})??0;}
export function nextRoleDeadline(now,existing,seconds,mode){
  if(existing>now&&mode==='ignore')return existing;
  return (existing>now&&mode==='extend'?existing:now)+seconds*1000;
}
