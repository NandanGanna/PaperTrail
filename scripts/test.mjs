import { execFileSync } from 'node:child_process';
import { closeSync, copyFileSync, mkdtempSync, openSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'papertrail-tests-'));
const db = join(dir, 'test.db');
process.env.DATABASE_URL = 'file:' + db.replaceAll('\\', '/');
process.env.REFERENCE_DATE = '2027-01-11';
process.env.VERCEL = '0';
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
try {
  closeSync(openSync(db, 'wx'));
  run('node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate');
  process.env.TEST_SNAPSHOT = join(dir, 'snapshot.db');
  copyFileSync(db, process.env.TEST_SNAPSHOT);
  run('node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2));
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
