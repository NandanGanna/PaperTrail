import { requireStaff } from '@/lib/staff';
import { readJson, stageField } from '@/lib/api/request';
import { removeOrderFromHold } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const changedBy = await requireStaff();
    const { reference } = await context.params;
    const body = await readJson(request, ['expectedStage']);
    const updated = await removeOrderFromHold(reference, {
      changedBy, expectedStage: stageField(body.expectedStage),
    });
    return Response.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
