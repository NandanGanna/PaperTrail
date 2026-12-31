import { execFileSync } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';

// Only prepare the disposable, bundled template. Never seed the user's database.
process.env.DATABASE_URL = 'file:./demo-template.db';
closeSync(openSync('prisma/demo-template.db', 'w'));
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
run('node_modules/prisma/build/index.js', 'db', 'push');
run('node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts');
