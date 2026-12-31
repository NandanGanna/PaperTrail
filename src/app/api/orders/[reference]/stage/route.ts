import { requireStaff } from '@/lib/staff';
import { readJson, stageField } from '@/lib/api/request';
import { advanceOrderStage } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const changedBy = await requireStaff();
    const { reference } = await context.params;
    const body = await readJson(request, ['expectedStage', 'targetStage']);
    const updated = await advanceOrderStage(reference, {
      changedBy, expectedStage: stageField(body.expectedStage), targetStage: stageField(body.targetStage),
    });
    return Response.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
