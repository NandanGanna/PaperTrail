import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PATCH } from '@/app/api/orders/[reference]/stage/route';
import { POST as unhold } from '@/app/api/orders/[reference]/unhold/route';
import { POST as track } from '@/app/api/track/route';
import { GET as list } from '@/app/api/orders/route';
import { signIn, currentStaff, signOut } from '@/lib/staff';
import { randomBytes } from 'node:crypto';

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (key: string) => ({ value: jar.get(key) }),
    set: (key: string, value: string) => jar.set(key, value),
    delete: (key: string) => jar.delete(key),
  }),
}));

const code = randomBytes(24).toString('hex');
const context = { params: Promise.resolve({ reference: 'PT-1001' }) };
function request(text: string, method = 'PATCH') {
  return new NextRequest('http://localhost/api/orders', {
    method, body: text, headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  jar.clear();
  vi.stubEnv('STAFF_ACCESS_CODE', code);
});

describe('Staff access', () => {
  it('protects the order list and mutations before accessing the database', async () => {
    expect((await list(new NextRequest('http://localhost/api/orders'))).status).toBe(401);
    expect((await PATCH(request('{}'), context)).status).toBe(401);
  });

  it('rejects an invalid code and invalidates the cookie on sign out', async () => {
    await expect(signIn('Sam', 'incorrect')).rejects.toMatchObject({ statusCode: 401 });
    await signIn('Sam', code);
    expect(await currentStaff()).toBe('Sam');
    await signOut();
    expect(await currentStaff()).toBeNull();
  });

  it('rejects a tampered session', async () => {
    await signIn('Sam', code);
    jar.set('papertrail-staff', 'x' + jar.get('papertrail-staff'));
    expect(await currentStaff()).toBeNull();
  });
});

describe('Request validation', () => {
  it.each(['{', 'null', '[]', '{}', '{"targetStage":"ISSUED"}',
    '{"expectedStage":"SUBMITTED","targetStage":false}',
    '{"expectedStage":"SUBMITTED","targetStage":"ISSUED","changedBy":"Fake"}',
  ])('rejects invalid advances with body %s', async (body) => {
    await signIn('Sam', code);
    expect((await PATCH(request(body), context)).status).toBe(400);
  });

  it('rejects a malformed unhold request', async () => {
    await signIn('Sam', code);
    expect((await unhold(request('{', 'POST'), context)).status).toBe(400);
  });

  it('rejects unexpected sort keys before listing records', async () => {
    await signIn('Sam', code);
    expect((await list(new NextRequest('http://localhost/api/orders?sortBy=history'))).status).toBe(400);
  });

  it('rejects non-string tracking credentials', async () => {
    expect((await track(request('{"email":[],"reference":42}', 'POST'))).status).toBe(400);
  });
});
