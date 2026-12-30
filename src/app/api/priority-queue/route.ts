import { NextResponse } from 'next/server';
import { getPriorityQueue } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function GET() {
  try {
    const queue = await getPriorityQueue();
    return NextResponse.json(queue);
  } catch (error) {
    return handleApiError(error);
  }
}
