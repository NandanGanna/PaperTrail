import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { currentVisitor } from '@/lib/staff';
import { readFileSync } from 'node:fs';
import { BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import { readDatabase, writeDatabase } from '@/lib/database';

vi.mock('@/lib/staff', () => ({ currentVisitor: vi.fn() }));
vi.mock('@vercel/blob', async (importOriginal) => ({
  ...await importOriginal<typeof import('@vercel/blob')>(),
  get: vi.fn(), head: vi.fn(), put: vi.fn(),
}));

describe('Hosted SQLite snapshots', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.mocked(currentVisitor).mockResolvedValue({ id: 'visitor-a', name: 'Sam' });
    vi.mocked(head).mockResolvedValue({ etag: '"initial"' } as Awaited<ReturnType<typeof head>>);
    const bytes = readFileSync(join(process.env.DEMO_DATA_DIR!, 'demo-template.db'));
    vi.mocked(get).mockImplementation(async () => ({
      statusCode: 200, blob: { etag: 'W/"initial"' }, stream: new Response(bytes).body,
    } as Awaited<ReturnType<typeof get>>));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it('keeps reads private and publishes only a committed database', async () => {
    expect(await readDatabase((db) => db.order.count())).toBe(0);
    expect(put).not.toHaveBeenCalled();
    await writeDatabase((db) => db.order.create({ data: {
      reference: 'PT-TEST', service: 'APOSTILLE', stage: 'RECEIVED',
      email: 'test@example.com', customerName: 'Test',
      receivedOn: new Date(), stageSince: new Date(),
    } }));
    const [path, bytes, options] = vi.mocked(put).mock.calls[0];
    expect(path).toBe('papertrail/preview/visitors/visitor-a.db');
    expect(options).toMatchObject({ ifMatch: '"initial"', access: 'private', ttlDays: 1 });
    vi.mocked(get).mockResolvedValueOnce({
      statusCode: 200, blob: { etag: 'changed' },
      stream: new Response(bytes as Buffer<ArrayBuffer>).body,
    } as Awaited<ReturnType<typeof get>>);
    expect(await readDatabase((db) => db.order.count())).toBe(1);
  });

  it('keeps same-name sessions and anonymous tracking separate', async () => {
    const snapshots = new Map<string, Uint8Array>();
    vi.mocked(get).mockImplementation(async (path) => {
      const bytes = snapshots.get(path);
      if (!bytes) return null;
      return {
        statusCode: 200, blob: { etag: '"initial"' },
        stream: new Response(new Uint8Array(bytes)).body,
      } as Awaited<ReturnType<typeof get>>;
    });
    vi.mocked(put).mockImplementation(async (path, data) => {
      snapshots.set(path, data as Uint8Array);
      return { etag: '"initial"' } as Awaited<ReturnType<typeof put>>;
    });
    const count = () => readDatabase((db) => db.order.count());
    const first = { id: 'visitor-a', name: 'Sam' };
    const second = { id: 'visitor-b', name: 'Sam' };
    const use = (visitor: typeof first | null) => vi.mocked(currentVisitor).mockResolvedValue(visitor);
    const create = (reference: string) => writeDatabase((db) => db.order.create({
      data: {
        reference, service: 'APOSTILLE', stage: 'RECEIVED', customerName: 'Test',
        email: 'test@example.com', receivedOn: new Date(), stageSince: new Date(),
      },
    }));

    use(first);
    await create('FIRST');
    use(second);
    expect(await count()).toBe(0);
    await create('SECOND');
    expect(snapshots.size).toBe(2);
    use(first);
    expect(await readDatabase((db) => db.order.findMany())).toMatchObject([{ reference: 'FIRST' }]);
    use(null);
    vi.mocked(get).mockClear();
    expect(await count()).toBe(0);
    expect(get).not.toHaveBeenCalled();
    await expect(create('ANONYMOUS')).rejects.toMatchObject({ statusCode: 401 });
    expect(put).toHaveBeenCalledTimes(2);
  });

  it('refuses to write if storage metadata has moved ahead of the download', async () => {
    vi.mocked(head).mockResolvedValueOnce({ etag: '"newer"' } as Awaited<ReturnType<typeof head>>);
    await expect(writeDatabase((db) => db.order.count())).rejects.toMatchObject({ statusCode: 409 });
    expect(put).not.toHaveBeenCalled();
  });

  it('reports a concurrent save as a conflict without retrying it', async () => {
    vi.mocked(put).mockRejectedValueOnce(new BlobPreconditionFailedError());
    await expect(writeDatabase((db) => db.order.count())).rejects.toMatchObject({ statusCode: 409 });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('never uploads a failed transaction', async () => {
    await expect(writeDatabase(async () => { throw new Error('rollback'); })).rejects.toThrow('rollback');
    expect(put).not.toHaveBeenCalled();
  });
});
