import React from 'react';

export function SiteLinks({ website = {}, compact = false }) {
  const entries = [
    ['Discord', website.supportUrl],
    ['Terms of Service', website.termsUrl],
    ['Privacy Policy', website.privacyUrl],
    ['Security', website.securityUrl],
  ];
  return (
    <footer className={'site-links ' + (compact ? 'compact' : '')}>
      <div className="site-link-list">
        {entries.map(([label, url]) =>
          url ? (
            <a key={label} href={url} target="_blank" rel="noopener noreferrer">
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
