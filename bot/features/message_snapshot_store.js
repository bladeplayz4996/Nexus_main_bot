// Optional, bounded moderation evidence. Stored locally, not in TiDB or event_logs.
import { mkdirSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
export async function openMessageSnapshotStore({directory=process.env.NEXUS_MESSAGE_CACHE_DIR||'data/runtime/message-log-cache',now=Date.now,ttl=86400000,maxEntries=100000,maxGuild=50000,maxChannel=20000,maxBytes=128*1024*1024}={}) {
 const {DatabaseSync}=await import('node:sqlite');
 directory=resolve(directory);mkdirSync(directory,{recursive:true,mode:0o700});chmodSync(directory,0o700);
 const filename=join(directory,'snapshots.sqlite');const db=new DatabaseSync(filename);chmodSync(filename,0o600);
 db.exec(`PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON; PRAGMA busy_timeout=1000; PRAGMA cache_size=-2048; PRAGMA max_page_count=65536;
 CREATE TABLE IF NOT EXISTS snapshots(guild TEXT NOT NULL,channel TEXT NOT NULL,id TEXT NOT NULL,expires INTEGER NOT NULL,updated INTEGER NOT NULL,size INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(guild,channel,id));
 CREATE INDEX IF NOT EXISTS snap_expiry ON snapshots(expires); CREATE INDEX IF NOT EXISTS snap_updated ON snapshots(updated); CREATE INDEX IF NOT EXISTS snap_guild_updated ON snapshots(guild,updated); CREATE INDEX IF NOT EXISTS snap_channel_updated ON snapshots(guild,channel,updated);
 CREATE TABLE IF NOT EXISTS snapshot_totals(id INTEGER PRIMARY KEY CHECK(id=1),entries INTEGER NOT NULL,bytes INTEGER NOT NULL);
 INSERT OR IGNORE INTO snapshot_totals SELECT 1,COUNT(*),COALESCE(SUM(size),0) FROM snapshots;
 CREATE TRIGGER IF NOT EXISTS snap_totals_insert AFTER INSERT ON snapshots BEGIN UPDATE snapshot_totals SET entries=entries+1,bytes=bytes+NEW.size WHERE id=1; END;
 CREATE TRIGGER IF NOT EXISTS snap_totals_delete AFTER DELETE ON snapshots BEGIN UPDATE snapshot_totals SET entries=entries-1,bytes=bytes-OLD.size WHERE id=1; END;
 CREATE TRIGGER IF NOT EXISTS snap_totals_update AFTER UPDATE ON snapshots BEGIN UPDATE snapshot_totals SET bytes=bytes+NEW.size-OLD.size WHERE id=1; END;`);
 const stmt=s=>db.prepare(s);const expire=stmt('DELETE FROM snapshots WHERE min(expires,updated+86400000)<=?');
 const insert=stmt('INSERT INTO snapshots VALUES(?,?,?,?,?,?,?) ON CONFLICT(guild,channel,id) DO UPDATE SET expires=excluded.expires,updated=excluded.updated,size=excluded.size,body=excluded.body');
 const get=stmt('SELECT body FROM snapshots WHERE guild=? AND channel=? AND id=? AND min(expires,updated+86400000)>?');
 const del=stmt('DELETE FROM snapshots WHERE guild=? AND channel=? AND id=?');
 const clearGuild=stmt('DELETE FROM snapshots WHERE guild=?');const clearChannel=stmt('DELETE FROM snapshots WHERE guild=? AND channel=?');
 const trimChannel=stmt('DELETE FROM snapshots WHERE rowid IN (SELECT rowid FROM snapshots WHERE guild=? AND channel=? ORDER BY updated DESC,rowid DESC LIMIT -1 OFFSET ?)');
 const trimGuild=stmt('DELETE FROM snapshots WHERE rowid IN (SELECT rowid FROM snapshots WHERE guild=? ORDER BY updated DESC,rowid DESC LIMIT -1 OFFSET ?)');
 const trimGlobal=stmt('DELETE FROM snapshots WHERE rowid IN (SELECT rowid FROM snapshots ORDER BY updated DESC,rowid DESC LIMIT -1 OFFSET ?)');
 const totals=stmt('SELECT entries,bytes FROM snapshot_totals WHERE id=1');
 const oldest=stmt('DELETE FROM snapshots WHERE rowid=(SELECT rowid FROM snapshots ORDER BY updated,rowid LIMIT 1)');
 const scopes=stmt('SELECT DISTINCT guild,channel FROM snapshots');
 const prune=()=>expire.run(now());prune();
 return {put(g,c,id,value){if(!g||!c||!id||typeof value?.content!=='string')return;
   // Never persist attachment URLs, previous revisions or arbitrary raw gateway data.
   const {content,authorId,authorName,memberName,createdAt,editedAt,parentId,roleIds,poll}=value;
   const body=JSON.stringify({content:content.slice(0,4000),authorId,authorName,memberName,createdAt,editedAt,parentId,roleIds:roleIds?.slice(0,250),poll,attachments:(value.attachments??[]).slice(0,10).map(({id,name,size,contentType,spoiler})=>({id,name,size,contentType,spoiler}))});
   const size=Buffer.byteLength(body);if(size>32768||size>maxBytes)return;
   db.exec('BEGIN');try{const t=now();expire.run(t);insert.run(g,c,id,t+ttl,t,size,body);trimChannel.run(g,c,maxChannel);trimGuild.run(g,maxGuild);trimGlobal.run(maxEntries);while(totals.get().bytes>maxBytes)oldest.run();db.exec('COMMIT');}catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}
 },get(g,c,id){const row=get.get(g,c,id,now());return row?JSON.parse(row.body):undefined;},delete(g,c,id){del.run(g,c,id);},clearGuild(g){clearGuild.run(g);},clearChannel(g,c){clearChannel.run(g,c);},prune,scopes(){return scopes.all();},stats(){prune();return totals.get();},close(){db.close();}};
}
