import { field, readJson } from '@/lib/api/request';
import { NextRequest, NextResponse } from 'next/server';
import { CUSTOMER_STAGE_DESCRIPTIONS, STAGE_LABELS } from '@/lib/domain/constants';
import { verifyCustomerOrder } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request, ['reference', 'email']);
    const result = await verifyCustomerOrder(
      field(body.reference, 'order reference'), field(body.email, 'email address', 254)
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
