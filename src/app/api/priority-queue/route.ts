import { requireStaff } from '@/lib/staff';
import { NextResponse } from 'next/server';
import { getPriorityQueue } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function GET() {
  try {
    await requireStaff();
    const queue = await getPriorityQueue();
    return NextResponse.json(queue);
  } catch (error) {
    return handleApiError(error);
  }
}
