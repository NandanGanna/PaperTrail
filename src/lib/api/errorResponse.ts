import { NextResponse } from 'next/server';
import { DomainValidationError } from '@/lib/domain/orders';

export function handleApiError(error: unknown) {
  if (error instanceof DomainValidationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode }
    );
  }

  console.error('Unhandled API error:', error);
  return NextResponse.json(
    { error: 'An unexpected server error occurred.' },
    { status: 500 }
  );
}
