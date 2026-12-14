import NxSelect from './nx_select.jsx';
import React, { useEffect, useState } from 'react';
import { useDirtySources } from './dirty_sources.js';
import { ConfigPage, CollectionPage, TablePage } from './workspace.jsx';
export function ShopPage({ catalog, ...props }) {
  const [mode, setMode] = useState('categories'), [categories, setCategories] = useState([]),
    [category, setCategory] = useState(''), [error, setError] = useState('');
  const {forSource,isDirty} = useDirtySources(props.setDirty);
  const canSwitch = () => !isDirty('records') || confirm('Discard unsaved shop edits?');
  const refresh = () => props.api('/collections/shop_categories').then(r => {
    setCategories(r.items); setError('');
    setCategory(previous => r.items.some(x => x.id === previous) ? previous : '');
  }).catch(e => setError(e.message));
  useEffect(() => { if (mode === 'items') refresh(); }, [mode]);
  return <>
    <ConfigPage moduleKey="shop" spec={catalog.registry.shop} fieldKeys={['enabled']} {...props} setDirty={forSource('configuration')}/>
    <div className="panel">
      <h2>Shop management</h2><p>Create categories first, then add consumables or refundable role perks. Existing uncategorized items remain available.</p>
      <div className="row">
        <button className={mode === 'categories' ? '' : 'secondary'} onClick={() => { if (mode === 'categories' || canSwitch()) setMode('categories'); }}>Categories</button>
        <button className={mode === 'items' ? '' : 'secondary'} onClick={() => { if (mode === 'items' || canSwitch()) setMode('items'); }}>Items</button>
      </div>
      {error && <p className="error">{error}</p>}
      {mode === 'items' && <label className="field">Shopping category
        <NxSelect value={category} onChange={e => { if(canSwitch()) setCategory(e.target.value); }}>
          <option value="">Uncategorized / existing items</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.data.name}</option>)}
        </NxSelect>
      </label>}
    </div>
    {mode === 'categories'
      ? <CollectionPage key="categories" kind="shop_categories" schema={catalog.collections.shop_categories} {...props} setDirty={forSource('records')}/>
      : <CollectionPage key={'items:' + category} kind="shop" schema={catalog.collections.shop} fixedCategory={category} categories={categories} {...props} setDirty={forSource('records')}/>}
  </>;
}

export function BalanceAdjustment({api,access}){
  const [member,setMember]=React.useState(''),[amount,setAmount]=React.useState(''),[reason,setReason]=React.useState(''),[busy,setBusy]=React.useState(false),[status,setStatus]=React.useState('');
  const pending=React.useRef(null);
  if(!access?.admin)return null;
  async function submit(e){
    e.preventDefault();
    if(!window.confirm('Apply this Nexus Coin balance adjustment?'))return;
    setBusy(true);setStatus('');
    const values={member,amount:Number(amount),reason};
    if(!pending.current||pending.current.key!==JSON.stringify(values))pending.current={key:JSON.stringify(values),requestId:crypto.randomUUID()};
    try{
      const result=await api('/economy/adjust',{method:'POST',body:{...values,confirm:true,requestId:pending.current.requestId}});
      setStatus('Balance updated · wallet '+result.wallet+' Nexus Coins');pending.current=null;setAmount('');setReason('');
    }catch(e){setStatus(e.message);}finally{setBusy(false);}
  }
  return <form className="panel" onSubmit={submit}>
    <h2>Adjust member balance</h2><p>Administrator-only · positive values add coins; negative values remove coins.</p>
    <label className="field">Discord member ID<input required pattern="[0-9]{17,22}" value={member} onChange={e=>setMember(e.target.value)}/></label>
    <label className="field">Nexus Coin adjustment<input required type="number" step="1" min="-100000000" max="100000000" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    <label className="field">Audit reason<input required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <button disabled={busy||!Number(amount)}>{busy?'Applying…':'Apply adjustment'}</button>{status&&<p role="status">{status}</p>}
  </form>;
}
