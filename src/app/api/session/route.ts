import { signIn, signOut } from '@/lib/staff';
import { readJson, field } from '@/lib/api/request';
import { handleApiError } from '@/lib/api/errorResponse';

export async function POST(request: Request) {
  try {
    const body = await readJson(request, ['name', 'code']);
    await signIn(field(body.name, 'name', 60), field(body.code, 'access code', 256));
    return Response.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  await signOut();
  return new Response(null, { status: 204 });
}
