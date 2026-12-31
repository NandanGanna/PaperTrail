import { Prisma, PrismaClient } from '@prisma/client';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DomainValidationError } from './domain/orders';
import { prisma } from './prisma';

// Small, shared demo database. Run each query on an isolated SQLite copy,
// then conditionally publish a committed change against the original ETag.
async function withDatabase<T>(write: boolean, query: (db: PrismaClient) => Promise<T>) {
  if (process.env.VERCEL !== '1') return query(prisma);

  const environment = process.env.VERCEL_ENV === 'production' ? 'production' : 'preview';
  const path = `papertrail/${environment}/orders-v1.db`;
  const existing = await get(path, { access: 'private', useCache: false });
  const snapshot = existing?.statusCode === 200 ? existing : null;
  const dir = await mkdtemp(join(tmpdir(), 'papertrail-'));
  const file = join(dir, 'orders.db');
  try {
    if (snapshot) {
      await writeFile(file, new Uint8Array(await new Response(snapshot.stream).arrayBuffer()));
    } else {
      await copyFile(join(process.cwd(), 'prisma', 'demo-template.db'), file);
    }
    const db = new PrismaClient({ datasourceUrl: `file:${file}` });
    let result: T;
    try {
      result = await query(db);
    } finally {
      await db.$disconnect();
    }
    if (write) {
      await put(path, await readFile(file), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: Boolean(snapshot),
        ifMatch: snapshot?.blob.etag,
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
