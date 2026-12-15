# Security Policy

**Published:** 1 December 2026 (01/12/2026)  
**Security contact:** [ntgyt4996@gmail.com](mailto:ntgyt4996@gmail.com)

Nexus is designed to support permission-aware community management, with server-specific configuration, administrative access controls and security automation. This policy describes how to report a vulnerability responsibly and how to use the service safely.

## 1. Reporting a security issue

Send potential vulnerabilities privately to [ntgyt4996@gmail.com](mailto:ntgyt4996@gmail.com) with the subject **Nexus Security Report**. Include:

- The affected feature, version or dashboard page.
- A concise description of the issue and its potential impact.
- Steps to reproduce the issue in an authorized environment.
- Redacted evidence, such as screenshots or error messages.

Do not send Discord tokens, database credentials, session cookies, private user data or other secrets. Reports are reviewed to understand the issue, validate the affected behavior and determine appropriate remediation. Avoid public disclosure while remediation is in progress.

## 2. Responsible testing

Only test systems and Discord servers you own or are explicitly authorized to assess. Avoid actions that disrupt services, access other users' data, bypass authorization or apply real sanctions to members. Do not perform denial-of-service testing or extract information unrelated to demonstrating an issue.

## 3. Access and configuration safeguards

- Use Discord permissions and role hierarchy appropriate for each enabled feature.
- Restrict security permits, quarantine controls, backups and sensitive configuration to authorized people.
- Use limited main and automatic roles rather than roles with unnecessary elevated permissions.
- Keep moderation logs, review queues, backups and case evidence accessible only to trusted staff.
- Review automatic sanctions and restore actions before relying on them in production.

The Honeypot single-trap feature requires a dedicated ordinary text channel, a current Nexus-owned pinned warning and valid channel permissions. Use a separate staff log and validate readiness after changing permissions. Do not configure a normal conversation channel as a trap.

## 4. Service protection

Protect application credentials, OAuth secrets, webhook credentials and database access. Use trusted encrypted connections and appropriate data protection, maintain restricted backups, and keep the runtime and dependencies current. Rotate exposed credentials promptly.

Nexus checks permissions and configuration before applying supported security actions. Join Gate, verification, raid detection and Anti-Nuke are protective tools, not guarantees against every incident or incorrect classification.

## 5. Security incidents and recovery

If an account or integration is compromised, restrict its access, revoke affected credentials and preserve necessary evidence. Review configuration changes, moderation records and backups before restoring service. Contact Nexus privately if the incident involves the application or dashboard.

Nexus's safeguards complement Discord's native protections and responsible human moderation. This policy is not a certification or a guarantee of security.

Related documents: [Privacy Policy](PRIVACY.md) · [Terms of Service](TERMS.md) · [Documentation](README.md).
