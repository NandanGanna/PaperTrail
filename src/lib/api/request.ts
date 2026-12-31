import { OrderStage } from '@prisma/client';
import { DomainValidationError } from '@/lib/domain/orders';

export async function readJson(request: Request, allowed: string[]) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new DomainValidationError('Expected a JSON request.', 415);
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !allowed.includes(key))) {
    throw new DomainValidationError('Invalid request body.');
  }
  return body as Record<string, unknown>;
}

export function field(value: unknown, label: string, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new DomainValidationError(`Enter a valid ${label} (up to ${max} characters).`);
  }
  return value.trim();
}

export function stageField(value: unknown): OrderStage {
  if (typeof value !== 'string' || !Object.hasOwn(OrderStage, value)) {
    throw new DomainValidationError('Provide a valid order stage.');
  }
  return value as OrderStage;
}
