import { NextRequest, NextResponse } from 'next/server';
import { CUSTOMER_STAGE_DESCRIPTIONS, STAGE_LABELS } from '@/lib/domain/constants';
import { verifyCustomerOrder } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      reference?: string;
      email?: string;
    };

    const result = await verifyCustomerOrder(
      body.reference ?? '',
      body.email ?? ''
    );

    return NextResponse.json({
      ...result,
      stageLabel: STAGE_LABELS[result.stage],
      stageDescription: CUSTOMER_STAGE_DESCRIPTIONS[result.stage],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
