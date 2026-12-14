// Never retain message bodies, credentials, URLs, or arbitrary text in new audit diffs.
const canonical=v=>JSON.stringify(v);
const safeValue=(key,value)=>{
 if(/token|secret|password|webhook|key|credential|content|message|description|url|text/i.test(key))return undefined;
 if(typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value)))return value;
 if(/^(role|botRole|channel|pendingRole|rewardRole|quarantineRole)$/.test(key)&&typeof value==='string'&&/^\d{17,22}$/.test(value))return value;
 return undefined;
};
export function auditFieldChanges(before={},after={}){
 const result=[];
 for(const field of new Set([...Object.keys(before??{}),...Object.keys(after??{})])){
  const a=before?.[field],b=after?.[field];
  if(canonical(a)===canonical(b))continue;
  const oldValue=safeValue(field,a),newValue=safeValue(field,b);
  result.push({field,...(oldValue!==undefined?{before:oldValue}:{}),...(newValue!==undefined?{after:newValue}:{})});
  if(result.length>=80)break;
 }
 return result;
}
