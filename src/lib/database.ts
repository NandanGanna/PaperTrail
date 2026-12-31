import { Prisma, PrismaClient } from '@prisma/client';
import { BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import { constants } from 'node:fs';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DomainValidationError } from './domain/orders';
import { currentVisitor } from './staff';

function templatePath() {
  const base = process.env.DEMO_DATA_DIR ?? join(process.cwd(), 'prisma');
  return join(base, 'demo-template.db');
}

async function runQuery<T>(file: string, query: (db: PrismaClient) => Promise<T>) {
  const db = new PrismaClient({ datasourceUrl: 'file:' + file.replaceAll('\\', '/') });
  try {
    return await query(db);
  } finally {
    await db.$disconnect();
  }
}

async function withDatabase<T>(write: boolean, query: (db: PrismaClient) => Promise<T>) {
  const visitor = await currentVisitor();
  if (write && !visitor) throw new DomainValidationError('Start a demo to make changes.', 401);

  // Anonymous customer lookups always use the unchanged sample data.
  if (process.env.VERCEL !== '1') {
    const template = templatePath();
    if (!visitor) return runQuery(template, query);
    const file = join(dirname(template), 'demo-' + visitor.id + '.db');
    try {
      await copyFile(template, file, constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    return runQuery(file, query);
  }

  const environment = process.env.VERCEL_ENV === 'production' ? 'production' : 'preview';
  const path = visitor ? `papertrail/${environment}/visitors/${visitor.id}.db` : null;
  const existing = path ? await get(path, { access: 'private', useCache: false }) : null;
  const snapshot = existing?.statusCode === 200 ? existing : null;
  const dir = await mkdtemp(join(tmpdir(), 'papertrail-'));
  const file = join(dir, 'orders.db');
  try {
    if (snapshot) {
      await writeFile(file, new Uint8Array(await new Response(snapshot.stream).arrayBuffer()));
    } else {
      await copyFile(templatePath(), file);
    }
    const result = await runQuery(file, query);
    if (write && path) {
      // Private downloads can return a weak HTTP ETag (W/"..."). The
      // conditional upload needs the storage ETag. Only use it if it still
      // identifies the version we fetched, never a newer concurrent save.
      let ifMatch: string | undefined;
      if (snapshot) {
        const metadata = await head(path);
        const downloaded = snapshot.blob.etag;
        if (!metadata.etag || (downloaded !== metadata.etag && downloaded !== 'W/' + metadata.etag)) {
          throw new BlobPreconditionFailedError();
        }
        ifMatch = metadata.etag;
      }
      await put(path, await readFile(file), {
        access: 'private',
        addRandomSuffix: false,
        ttlDays: 1,
        allowOverwrite: Boolean(snapshot),
        ifMatch,
      });
    }
    return result;
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError ||
        (error instanceof Error && /already exists/i.test(error.message))) {
      throw new DomainValidationError('This order list changed. Refresh and try again.', 409);
    }
    throw error;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function readDatabase<T>(query: (db: PrismaClient) => Promise<T>) {
  return withDatabase(false, query);
}

export function writeDatabase<T>(query: (tx: Prisma.TransactionClient) => Promise<T>) {
  return withDatabase(true, (db) => db.$transaction(query));
}
