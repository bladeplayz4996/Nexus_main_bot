// Explicit owner-only publish path. No create, delete, bulk overwrite, or retry loop.
function descriptions(commands){
 const out=new Map();
 const visit=(options,path)=>{for(const o of options??[]){const p=path+'.'+o.name;out.set(p,{description:o.description,type:o.type});visit(o.options,p)}};
 for(const c of commands){out.set(c.name,{description:c.description,type:1});visit(c.options,c.name)}
 return out;
}
export function changedMapKeys(before={},after={}){return [...new Set([...Object.keys(before??{}),...Object.keys(after??{})])].filter(k=>JSON.stringify(before?.[k])!==JSON.stringify(after?.[k]));}
export function changedDescriptionPaths(before,after){
 const old=descriptions(before),next=descriptions(after);
 return [...next].filter(([path,v])=>old.get(path)?.description!==v.description).map(([path])=>path);
}
export async function patchExistingDescriptions({rest,route,commands,paths}){
 const catalog=descriptions(commands),wanted=[...new Set(paths??[])].filter(p=>catalog.has(p));
 const result={updated:[],unchanged:[],missing:[],failed:[]};
 if(!wanted.length)return result;
 let rows;
 try{rows=await rest.get(route);if(!Array.isArray(rows))throw Error('Invalid command listing');}
 catch{result.failed.push(...wanted);return result;}
 const roots=new Map();
 for(const p of wanted){const root=p.split('.')[0];if(!roots.has(root))roots.set(root,[]);roots.get(root).push(p);}
 let halted=false;
 for(const [root,keys] of roots){
  if(halted){result.failed.push(...keys);continue;}
  const command=rows.find(r=>r.type===1&&r.name===root);
  if(!command||!command.id){result.missing.push(...keys);continue;}
  const body={},options=structuredClone(command.options??[]),changes=[];
  for(const p of keys){
   const target=catalog.get(p),parts=p.split('.').slice(1);
   if(!parts.length){if(command.description===target.description)result.unchanged.push(p);else{body.description=target.description;changes.push(p);}continue;}
   let node,children=options;
   for(const part of parts){node=children?.find(o=>o.name===part);if(!node)break;children=node.options;}
   if(!node||node.type!==target.type){result.missing.push(p);continue;}
   if(node.description===target.description){result.unchanged.push(p);continue;}
   node.description=target.description;body.options=options;changes.push(p);
  }
  if(!changes.length)continue;
  try{await rest.patch(route+'/'+command.id,{body});result.updated.push(...changes);}
  catch{result.failed.push(...changes);halted=true;}
 }
 return result;
}
