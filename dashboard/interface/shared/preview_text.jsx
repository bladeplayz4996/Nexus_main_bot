import React from 'react';
import {EmojiText} from './emoji_picker.jsx';

// Deliberately render a small Discord-style formatting subset as React text.
// Never inject HTML or execute imported markup.
export default function PreviewText({value,resources}){
 const text=String(value??''),parts=[];
 const pattern=/(\x60\x60\x60[\s\S]*?\x60\x60\x60|\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|<t:\d{1,12}:[tTdDfFR]>)/g;
 let last=0;
 const render=(s,key)=><EmojiText key={key} value={s} resources={resources}/>;
 for(const m of text.matchAll(pattern)){
  if(m.index>last)parts.push(render(text.slice(last,m.index),'t'+last));
  const v=m[0],k='m'+m.index;
  if(v.startsWith('```'))parts.push(<code className="nx-preview-code-block" key={k}>{v.slice(3,-3).replace(/^\w+\n/,'')}</code>);
  else if(v.startsWith('`'))parts.push(<code key={k}>{v.slice(1,-1)}</code>);
  else if(v.startsWith('**'))parts.push(<strong key={k}>{render(v.slice(2,-2),k+'b')}</strong>);
  else if(v.startsWith('__'))parts.push(<u key={k}>{render(v.slice(2,-2),k+'u')}</u>);
  else if(v.startsWith('~~'))parts.push(<s key={k}>{render(v.slice(2,-2),k+'s')}</s>);
  else if(v.startsWith('*'))parts.push(<em key={k}>{render(v.slice(1,-1),k+'i')}</em>);
  else if(v.startsWith('['))parts.push(<span className="nx-preview-link" key={k}>{render(v.slice(1,v.indexOf('](')),k+'l')}</span>);
  else{const time=Number(v.split(':')[1])*1000,date=new Date(time);parts.push(<span className="nx-preview-timestamp" key={k}>{Number.isFinite(+date)?date.toLocaleString():v}</span>);}
  last=m.index+v.length;
 }
 if(last<text.length)parts.push(render(text.slice(last),'t'+last));
 return <span>{parts}</span>;
}
