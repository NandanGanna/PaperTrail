import { appendFileSync, readFileSync, constants, copyFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

if (!existsSync('.env')) {
  copyFileSync('.env.example', '.env', constants.COPYFILE_EXCL);
}

if (!process.env.DEMO_SESSION_SECRET && !/^DEMO_SESSION_SECRET=/m.test(readFileSync('.env', 'utf8'))) {
  appendFileSync('.env', '\nDEMO_SESSION_SECRET=' + randomBytes(32).toString('base64url') + '\n');
}
