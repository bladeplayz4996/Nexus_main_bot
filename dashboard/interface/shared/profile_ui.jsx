import React from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
import { ConfigPage } from './workspace.jsx';

export default function ProfilePage({ spec, onOpenLibrary, ...props }) {
  return (
    <>
      <ConfigPage moduleKey="profile" spec={spec} {...props} />
      {onOpenLibrary && <section className="panel"><div className="nx-plain-heading"><Lucide name="image" size={21}/><h2>Image library</h2></div><p>Manage reusable avatar and banner images in your server image library.</p><button className="secondary" onClick={onOpenLibrary}>Open image library</button></section>}
    </>
  );
}
