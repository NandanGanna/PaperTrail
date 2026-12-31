import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import { readDatabase, writeDatabase } from '@/lib/database';

vi.mock('@vercel/blob', async (importOriginal) => ({
  ...await importOriginal<typeof import('@vercel/blob')>(),
  get: vi.fn(), head: vi.fn(), put: vi.fn(),
}));

describe('Hosted SQLite snapshots', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL', '1');
    vi.mocked(head).mockResolvedValue({ etag: '"initial"' } as Awaited<ReturnType<typeof head>>);
    const bytes = readFileSync(process.env.TEST_SNAPSHOT!);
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
    expect(path).toContain('/preview/');
    expect(options).toMatchObject({ ifMatch: '"initial"', access: 'private' });
    vi.mocked(get).mockResolvedValueOnce({
      statusCode: 200, blob: { etag: 'changed' },
      stream: new Response(bytes as Buffer<ArrayBuffer>).body,
    } as Awaited<ReturnType<typeof get>>);
    expect(await readDatabase((db) => db.order.count())).toBe(1);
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
