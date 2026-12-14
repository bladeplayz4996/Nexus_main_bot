# Nexus Security

## Reporting

Report vulnerabilities privately to the deployment operator through the configured support server or security link. Include affected version, reproducible steps, impact and redacted logs. Do not test against servers without authorization, disclose tokens, exploit real users or publish sensitive data. The operator should acknowledge, triage, remediate and communicate responsibly.

## Deployment hardening

- Use HTTPS and a trusted reverse proxy; configure `PUBLIC_URL`, OAuth callback and trusted proxy hops precisely.
- Protect bot tokens, OAuth secrets, database credentials and webhook credentials using environment variables. Rotate immediately if exposed. Avoid sharing environment files, database exports or raw log archives.
- Restrict MySQL/TiDB connectivity and privileges; use TLS as supported. Maintain encrypted, access-controlled backups and routinely verify recoverability in a separate authorized environment.
- Keep Node.js and dependencies patched. Preserve lockfiles. Use an isolated test guild and nonproduction provider credentials for integration verification.
- Restrict owner access to explicit Discord IDs; enforce Discord permissions, server scopes, role hierarchy and bot permissions. Only the server owner should grant security permits. Review permissions before enabling automation.
- Use a dedicated quarantine role with appropriate channel denies. Main user/bot roles are granted after admission checks; avoid assigning powerful roles as a main or automatic role.
- Reserve an ordinary text channel for Honeypot; never enable punishment in a normal conversation channel. Single-trap enforcement requires a current Nexus-owned pinned warning and correct permissions. Use a separate staff log and validate readiness after changing channel access.
- Configure log/review channels restricted to trusted moderators. Never treat suspicious-account classification, verification, anti-raid or antinuke as infallible. Maintain a human review and recovery procedure.
- Use narrow external provider allowlists and remove unused API credentials. Provider search and notifications do not accept arbitrary provider URLs. RSS has separate host allowlist rules.

## Operational response

If compromised, stop Nexus, revoke or rotate credentials, isolate affected integrations, inspect audit records and backups, correct permissions, then restart from a trusted copy. Lockdown and restoration can modify Discord roles/channels; review and scope each operation. Never test destructive actions in production.

This document is an operator checklist, not a certification or guarantee of security.
