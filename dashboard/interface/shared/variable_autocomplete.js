// Match only an open placeholder at the caret; never change unrelated text.
export function variableToken(text, caret) {
  const prefix = String(text).slice(0, caret);
  const match = /\{([a-zA-Z0-9_.]*)$/.exec(prefix);
  if (!match) return null;
  const suffix = String(text).slice(caret);
  const tail = /^[a-zA-Z0-9_.]*\}/.exec(suffix);
  return {
    start: match.index,
    end: caret + (tail?.[0].length ?? 0),
    query: match[1],
  };
}

export function matchingVariables(variables, query) {
  const search = query.toLowerCase();
  return [...new Set(variables)]
    .filter((v) => typeof v === 'string' && v.toLowerCase().includes(search))
    .sort(
      (a, b) =>
        Number(b.toLowerCase().startsWith(search)) -
          Number(a.toLowerCase().startsWith(search)) || a.localeCompare(b),
    );
}

export function insertVariable(text, token, variable, maxLength) {
  const replacement = '{' + variable + '}';
  const value =
    text.slice(0, token.start) + replacement + text.slice(token.end);
  if (typeof maxLength === 'number' && value.length > maxLength) return null;
  return { value, caret: token.start + replacement.length };
}

export function mentionToken(text,caret){
  const prefix=String(text).slice(0,caret);
  // Do not offer mentions inside email/URL fragments, or already serialized Discord tokens.
  const match=/(^|[\s(\[{"'“])([@#])([^\s<>@#{}]*|)$/u.exec(prefix);
  if(!match)return null;
  const start=match.index+match[1].length;
  const tail=/^[\p{L}\p{N}_-]*/u.exec(String(text).slice(caret))?.[0]??'';
  return {kind:match[2]==='@'?'role':'channel',start,end:caret+tail.length,query:match[3]};
}
export function matchingMentions(resources={},kind,query=''){
 const list=kind==='role'?resources.roles??[]:(resources.channels??[]).filter(c=>![4].includes(c.type)&&c.visible!==false);
 const q=query.toLocaleLowerCase();
 return list.filter(x=>/^\d{17,22}$/.test(x.id)&&String(x.name??'').toLocaleLowerCase().includes(q))
   .sort((a,b)=>Number(String(b.name).toLocaleLowerCase().startsWith(q))-Number(String(a.name).toLocaleLowerCase().startsWith(q))||String(a.name).localeCompare(String(b.name))).slice(0,100);
}
export function insertTextToken(text,token,replacement,maxLength){
 const value=String(text).slice(0,token.start)+replacement+String(text).slice(token.end);
 if(typeof maxLength==='number'&&value.length>maxLength)return null;
 return {value,caret:token.start+replacement.length};
}
export function mentionMarkup(kind,id){
 return /^\d{17,22}$/.test(String(id))?(kind==='role'?'<@&'+id+'>':kind==='channel'?'<#'+id+'>':null):null;
}
