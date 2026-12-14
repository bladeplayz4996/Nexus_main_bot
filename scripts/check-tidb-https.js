import { createDatabasePool } from '../bot/global_addons/db.js';
import { verifyTiDBLock } from '../bot/global_addons/tidb_https.js';

// A read-only connection test against the existing migrated database.
// It deliberately does not call migrate() or start Discord.
let pool;
try {
  if(process.env.MYSQL_DRIVER!=='tidb_https')throw Error('Set MYSQL_DRIVER=tidb_https first');
  pool=createDatabasePool();
  const [rows]=await pool.query('SELECT DATABASE() AS database_name');
  if(!rows[0]?.database_name)throw Error('No database selected');
  console.log('HTTPS connection OK; database:',rows[0].database_name);
  await verifyTiDBLock(pool);
  console.log('Transaction and write-lock check OK (rolled back, no data changed)');
  const [counts]=await pool.query('SELECT COUNT(*) AS total FROM nexus_guilds');
  console.log('Existing guild records:',counts[0].total);
} catch(error){
  console.error('HTTPS check failed:',error.code??error.message);process.exitCode=1;
} finally {
  if(pool)await pool.end();
}
