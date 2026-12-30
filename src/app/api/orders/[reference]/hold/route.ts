import { NextRequest, NextResponse } from 'next/server';
import { placeOrderOnHold } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    let body: { reason?: unknown; changedBy?: string } = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const updated = await placeOrderOnHold(
      reference,
      body.reason,
      body.changedBy
    );

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
