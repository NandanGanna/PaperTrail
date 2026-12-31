import { requireStaff } from '@/lib/staff';
import { readJson, stageField, field } from '@/lib/api/request';
import { placeOrderOnHold } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const changedBy = await requireStaff();
    const { reference } = await context.params;
    const body = await readJson(request, ['expectedStage', 'reason']);
    const updated = await placeOrderOnHold(reference, {
      changedBy, expectedStage: stageField(body.expectedStage), reason: field(body.reason, 'hold reason', 500),
    });
    return Response.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
