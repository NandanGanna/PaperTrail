import { requireStaff } from '@/lib/staff';
import { NextResponse } from 'next/server';
import { getDashboardStats } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function GET() {
  try {
    await requireStaff();
    const stats = await getDashboardStats();
    return NextResponse.json(stats);
  } catch (error) {
    return handleApiError(error);
  }
}
