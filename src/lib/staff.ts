import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { DomainValidationError } from './domain/orders';

const cookieName = 'papertrail-demo';
const lifetime = 8 * 3600;

function sessionKey() {
  const secret = process.env.DEMO_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new DomainValidationError('Demo sessions are not configured.', 503);
  }
  return new TextEncoder().encode(secret);
}

// A name labels the audit trail. Only the random, signed ID selects the data.
export async function signIn(name: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(name).setJti(randomUUID()).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + lifetime)
    .sign(sessionKey());

  (await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: lifetime,
    secure: process.env.VERCEL === '1',
  });
}

export async function currentVisitor() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  const key = sessionKey();
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'], requiredClaims: ['sub', 'jti', 'exp'],
    });
    if (!payload.sub || !payload.jti || !/^[a-f0-9-]{36}$/.test(payload.jti)) return null;
    return { id: payload.jti, name: payload.sub };
  } catch {
    return null;
  }
}

export async function requireStaff() {
  const visitor = await currentVisitor();
  if (!visitor) throw new DomainValidationError('Enter your name to start a demo.', 401);
  return visitor.name;
}

export async function signOut() {
  (await cookies()).delete(cookieName);
}
