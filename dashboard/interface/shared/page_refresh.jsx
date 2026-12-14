import React,{createContext,useContext,useEffect,useRef} from 'react';
// Each mounted server module registers its read/reload action, so the sidebar
// can refresh the current page without resetting its local state or drafts.
export const PageRefreshContext=createContext(null);
export function usePageRefresh(callback){
 const registry=useContext(PageRefreshContext),latest=useRef(callback);
 latest.current=callback;
 useEffect(()=>{if(!registry)return;const run=()=>latest.current();registry.add(run);return()=>registry.delete(run)},[registry]);
}
