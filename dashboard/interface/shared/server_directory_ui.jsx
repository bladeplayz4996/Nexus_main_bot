import React from 'react';
import { serverGroups, guildInvite } from './server_directory.js';

export default function ServerDirectory({
  guilds,
  query,
  clientId,
  website,
  select,
}) {
  const { available, restricted } = serverGroups(guilds, query);
  const groups = [
    [
      'Manage or add NEXUS',
      'Servers with dashboard access or permission to install the bot. Installed, manageable servers appear first.',
      available,
    ],
    [
      'Other servers',
      'Servers you joined but cannot manage or install NEXUS into, or whose status cannot currently be verified.',
      restricted,
    ],
  ];
  return (
    <div className="directory-groups">
      {groups.map(([title, detail, items]) => (
        <section className="directory-group" key={title}>
          <div className="spread">
            <h2>{title}</h2>
            <span className="badge">{items.length}</span>
          </div>
          <p className="muted">{detail}</p>
          {items.length ? (
            <div className="servergrid">
              {items.map((g) => {
                const invite =
                  g.inviteable &&
                  guildInvite(clientId, g.id, website?.invitePermissions);
                return (
                  <article className="panel servercard" key={g.id}>
                    <div className="server-card-head">
                      {g.icon ? (
                        <img className="guildicon" src={g.icon} alt="" />
                      ) : (
                        <span className="guildicon">
                          {g.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span
                        className={
                          'badge ' + (g.manageable ? 'green' : 'amber')
                        }
                      >
                        {g.manageable
                          ? g.access?.level === 'owner' ? 'Server owner' : g.access?.level === 'administrator' ? 'Administrator' : g.access?.level === 'manager' ? 'Server manager' : 'Role access'
                          : g.inviteable
                            ? 'Ready to install'
                            : g.installationKnown === false
                              ? 'Status unavailable'
                              : g.installed
                                ? 'No dashboard access'
                                : 'Not installed'}
                      </span>
                    </div>
                    <h2>{g.name}</h2>
                    <small>{g.id}</small>
                    {g.manageable ? (
                      <button onClick={() => select(g.id)}>
                        Manage server
                      </button>
                    ) : invite ? (
                      <a className="button secondary" href={invite}>
                        Invite Nexus
                      </a>
                    ) : (
                      <p className="muted">Management unavailable</p>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty">No matching servers in this section.</div>
          )}
        </section>
      ))}
    </div>
  );
}
