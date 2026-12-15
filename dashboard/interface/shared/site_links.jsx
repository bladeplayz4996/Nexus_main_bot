import React from 'react';
import { publicDocs } from '../../../shared/public_docs.js';

export function SiteLinks({ website = {}, compact = false }) {
  const entries = [
    ['Discord', website.supportUrl],
    ['Documentation', publicDocs.documentationUrl],
    ['Terms of Service', publicDocs.termsUrl],
    ['Privacy Policy', publicDocs.privacyUrl],
    ['Security', publicDocs.securityUrl],
  ];
  return (
    <footer className={'site-links ' + (compact ? 'compact' : '')}>
      <div className="site-link-list">
        {entries.map(([label, url]) =>
          url ? (
            <a key={label} href={url} target={url.startsWith('/docs/') ? undefined : "_blank"} rel={url.startsWith('/docs/') ? undefined : "noopener noreferrer"}>
              {label}
            </a>
          ) : (
            <span
              key={label}
              className="unconfigured-link"
              aria-disabled="true"
              title={label + ' URL has not been configured by the operator'}
            >
              {label}
            </span>
          ),
        )}
      </div>
      <span className="version-label">
        NEXUS · {website.version ?? 'V17.1.0'}
      </span>
    </footer>
  );
}
