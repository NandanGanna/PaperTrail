import { closeSync, constants, copyFileSync, existsSync, openSync } from 'node:fs';

if (!existsSync('.env') && !process.env.DATABASE_URL) {
  copyFileSync('.env.example', '.env', constants.COPYFILE_EXCL);
}
// Some Prisma SQLite engines require the file to exist before the first push.
// Append mode creates it without truncating any existing orders.
closeSync(openSync('prisma/dev.db', 'a'));
