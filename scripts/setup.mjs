import { appendFileSync, readFileSync, closeSync, constants, copyFileSync, existsSync, openSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

if (!existsSync('.env') && !process.env.DATABASE_URL) {
  copyFileSync('.env.example', '.env', constants.COPYFILE_EXCL);
}
// Some Prisma SQLite engines require the file to exist before the first push.
// Append mode creates it without truncating any existing orders.
closeSync(openSync('prisma/dev.db', 'a'));

if (!process.env.STAFF_ACCESS_CODE && (!existsSync('.env') ||
    !/^STAFF_ACCESS_CODE=/m.test(readFileSync('.env', 'utf8')))) {
  appendFileSync('.env', '\nSTAFF_ACCESS_CODE=' + randomBytes(18).toString('base64url') + '\n');
}
console.log('For local staff access, use STAFF_ACCESS_CODE from .env or your environment.');
