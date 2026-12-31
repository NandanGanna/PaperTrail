import { createHash, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { DomainValidationError } from './domain/orders';

const cookieName = 'papertrail-staff';
const hash = (text: string) => createHash('sha256').update(text).digest();

function accessCode() {
  const code = process.env.STAFF_ACCESS_CODE;
  if (!code || code.length < 16) {
    throw new DomainValidationError('Staff access is not configured.', 503);
  }
  return code;
}

export async function signIn(name: string, code: string) {
  const secret = accessCode();
  if (!timingSafeEqual(hash(code), hash(secret))) {
    throw new DomainValidationError('Check your staff access code.', 401);
  }
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(name).setIssuedAt().setExpirationTime('8h')
    .sign(hash('papertrail-session:' + secret));

  (await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 8 * 3600,
    secure: process.env.VERCEL === '1',
  });
}

export async function currentStaff() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  const key = hash('papertrail-session:' + accessCode());
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'], requiredClaims: ['sub', 'exp'],
    });
    return payload.sub || null;
  } catch {
    return null;
  }
}

export async function requireStaff() {
  const name = await currentStaff();
  if (!name) throw new DomainValidationError('Sign in to continue.', 401);
  return name;
}

export async function signOut() {
  (await cookies()).delete(cookieName);
}
