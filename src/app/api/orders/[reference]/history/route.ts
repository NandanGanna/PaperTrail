import { requireStaff } from '@/lib/staff';
import { NextRequest, NextResponse } from 'next/server';
import { getOrderByReference } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    await requireStaff();
    const { reference } = await context.params;
    const order = await getOrderByReference(reference);
    return NextResponse.json({
      reference: order.reference,
      history: order.history,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
