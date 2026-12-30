import { NextRequest, NextResponse } from 'next/server';
import { OrderStage } from '@prisma/client';
import { advanceOrderStage } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    let body: { targetStage?: OrderStage; changedBy?: string } = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const updated = await advanceOrderStage(reference, {
      targetStage: body.targetStage,
      changedBy: body.changedBy,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
