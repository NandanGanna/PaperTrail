import { requireStaff } from '@/lib/staff';
import { NextRequest, NextResponse } from 'next/server';
import { OrderStage, ServiceType } from '@prisma/client';
import { OrderRiskStatus } from '@/lib/domain/constants';
import { DomainValidationError } from '@/lib/domain/orders';
import { listOrders } from '@/lib/services/orderService';
import { handleApiError } from '@/lib/api/errorResponse';

export async function GET(request: NextRequest) {
  try {
    await requireStaff();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') ?? undefined;
    const service = (searchParams.get('service') as ServiceType | 'ALL') ?? 'ALL';
    const stage = (searchParams.get('stage') as OrderStage | 'ALL') ?? 'ALL';
    const status = (searchParams.get('status') as OrderRiskStatus | 'ALL') ?? 'ALL';
    const sortBy =
      (searchParams.get('sortBy') as 'dueDate' | 'receivedOn' | 'reference') ??
      'dueDate';
    const sortOrder =
      (searchParams.get('sortOrder') as 'asc' | 'desc') ?? 'asc';
    const page = Number(searchParams.get('page') ?? '1');
    const limit = Number(searchParams.get('limit') ?? '50');

    if (!['reference', 'receivedOn', 'dueDate'].includes(sortBy) ||
        !['asc', 'desc'].includes(sortOrder) ||
        !Number.isSafeInteger(page) || !Number.isSafeInteger(limit) || page < 1 || limit < 1) {
      throw new DomainValidationError('Invalid sort or pagination options.');
    }

    const result = await listOrders({
      search,
      service,
      stage,
      status,
      sortBy,
      sortOrder,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 50,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
