import { NextRequest, NextResponse } from 'next/server';
import { removeOrderFromHold } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    let body: { changedBy?: string } = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const updated = await removeOrderFromHold(reference, body.changedBy);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
