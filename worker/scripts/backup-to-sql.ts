// Turns a JSON backup (from /api/export of the Node server) into SQL for D1.
// Old state versions (1, 2) are upgraded to v3 on the way.
//
//   node scripts/backup-to-sql.ts <user-id 1|2> <backup.json> > import.sql
//   npx wrangler d1 execute roadmap --remote --file import.sql
//
// Run it after the site has been opened once, so the user rows exist. Passwords are not in backups:
// the owner sets one on first open (/api/setup), the friend's is set in Настройки.
import { readFileSync } from 'node:fs';
import { upgradeToV3 } from '../src/upgrade.ts';

const [userArg, file] = process.argv.slice(2);
const userId = Number(userArg);
if ((userId !== 1 && userId !== 2) || !file) {
  console.error('Usage: node scripts/backup-to-sql.ts <1|2> <backup.json>');
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, 'utf8'));
if (backup?.format !== 'master-roadmap' || backup?.version !== 1) throw new Error('Not a master-roadmap backup, version 1.');
const state = upgradeToV3(backup.state, userId);
const quoted = "'" + JSON.stringify(state).replaceAll("'", "''") + "'";
console.log(`UPDATE user_workspaces SET revision=revision+1, payload=${quoted} WHERE user_id=${userId};`);
