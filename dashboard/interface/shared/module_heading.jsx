import React from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
export default function ModuleHeading({category,title,description,enabled,onToggle,onBack,disabled=false,children}){
 return <div className="nx-module-heading"><div className="nx-module-heading-copy"><div className="nx-module-title">{category&&<><span className="nx-module-category">{onBack?<button type="button" className="link" aria-label={'All '+category.toLowerCase()} onClick={onBack}>{category}</button>:category}<Lucide name="chevron-right" size={17}/></span></>}<h1>{title}</h1></div>{description&&<p>{description}</p>}{children}</div>{typeof enabled==='boolean'&&<label className="switchline nx-module-switch" title={enabled?'Enabled':'Disabled'}><input type="checkbox" role="switch" aria-label={'Enable '+title} checked={enabled} disabled={disabled} onChange={e=>onToggle(e.target.checked)}/></label>}</div>;
}
