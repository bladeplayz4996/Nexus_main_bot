// Adapted from Testify's Card, CardRow, Button and PageHeader under MIT.
import React from 'react';
const cn=(...values)=>values.filter(Boolean).join(' ');
const PADDING={none:'nx-pad-none',compact:'nx-pad-compact',default:'nx-pad-default'};
export function Card({padding='default',className,...props}){return <section className={cn('panel',PADDING[padding],className)} {...props}/>}
export function Button({variant='primary',className,...props}){return <button type="button" data-variant={variant} className={cn(variant==='primary'?'':variant,className)} {...props}/>}
export function PageHeader({title,subtitle,action}){return <header className="pageheading"><div><h1>{title}</h1>{subtitle&&<p className="muted">{subtitle}</p>}</div>{action}</header>}
export function CardRow({children,action}){return <div className="nx-card-row"><div>{children}</div>{action}</div>}
