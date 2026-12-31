import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PATCH } from '@/app/api/orders/[reference]/stage/route';
import { POST as unhold } from '@/app/api/orders/[reference]/unhold/route';
import { POST as track } from '@/app/api/track/route';
import { GET as list } from '@/app/api/orders/route';
import { POST as startDemo } from '@/app/api/session/route';
import { signIn, currentVisitor, signOut } from '@/lib/staff';
import { randomBytes } from 'node:crypto';

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (key: string) => ({ value: jar.get(key) }),
    set: (key: string, value: string) => jar.set(key, value),
    delete: (key: string) => jar.delete(key),
  }),
}));

const context = { params: Promise.resolve({ reference: 'PT-1001' }) };
function request(text: string, method = 'PATCH') {
  return new NextRequest('http://localhost/api/orders', {
    method, body: text, headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  jar.clear();
  vi.stubEnv('DEMO_SESSION_SECRET', randomBytes(32).toString('hex'));
});

describe('Staff access', () => {
  it('protects the order list and mutations before accessing the database', async () => {
    expect((await list(new NextRequest('http://localhost/api/orders'))).status).toBe(401);
    expect((await PATCH(request('{}'), context)).status).toBe(401);
  });

  it('accepts only a name and issues independent sessions for identical names', async () => {
    const start = () => startDemo(request('{"name":"  Sam  "}', 'POST'));
    expect((await start()).status).toBe(200);
    const first = await currentVisitor();
    expect(first?.name).toBe('Sam');
    await signOut();
    expect(await currentVisitor()).toBeNull();
    expect((await start()).status).toBe(200);
    expect((await currentVisitor())?.id).not.toBe(first?.id);
  });

  it.each([{}, { name: '   ' }, { name: 123 }, { name: 'Sam', id: 'other' },
    { name: 'Sam', code: 'legacy' }, { name: 'x'.repeat(61) },
  ])('rejects invalid session data %j', async (body) => {
    expect((await startDemo(request(JSON.stringify(body), 'POST'))).status).toBe(400);
    expect(await currentVisitor()).toBeNull();
  });

  it('rejects a tampered session', async () => {
    await signIn('Sam');
    jar.set('papertrail-demo', 'x' + jar.get('papertrail-demo'));
    expect(await currentVisitor()).toBeNull();
  });
});

describe('Request validation', () => {
  it.each(['{', 'null', '[]', '{}', '{"targetStage":"ISSUED"}',
    '{"expectedStage":"SUBMITTED","targetStage":false}',
    '{"expectedStage":"SUBMITTED","targetStage":"ISSUED","changedBy":"Fake"}',
  ])('rejects invalid advances with body %s', async (body) => {
    await signIn('Sam');
    expect((await PATCH(request(body), context)).status).toBe(400);
  });

  it('rejects a malformed unhold request', async () => {
    await signIn('Sam');
    expect((await unhold(request('{', 'POST'), context)).status).toBe(400);
  });

  it('rejects unexpected sort keys before listing records', async () => {
    await signIn('Sam');
    expect((await list(new NextRequest('http://localhost/api/orders?sortBy=history'))).status).toBe(400);
  });

  it('rejects non-string tracking credentials', async () => {
    expect((await track(request('{"email":[],"reference":42}', 'POST'))).status).toBe(400);
  });
});
