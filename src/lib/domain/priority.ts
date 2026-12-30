import { Order } from '@prisma/client';
import { getReferenceDate } from '@/lib/config';
import { STAGE_LABELS } from './constants';
import { countWorkingDaysBetween, toIsoDateString } from './dates';
import { EnrichedOrder, enrichOrder } from './orders';

export interface ScoreFactor {
  label: string;
  points: number;
}

export interface PrioritizedOrder {
  rank: number;
  order: EnrichedOrder;
  score: number;
  scoreBreakdown: ScoreFactor[];
  reasons: string[];
  suggestedNextAction: string;
}

export interface HeldQueueItem {
  order: EnrichedOrder;
  suggestedNextAction: string;
  reason: string;
}

export interface PriorityQueueResult {
  referenceDate: string;
  totalOpenOrders: number;
  recommendedOrders: PrioritizedOrder[];
  heldOrders: HeldQueueItem[];
}

export function buildPriorityQueue(
  orders: Order[],
  referenceDate: Date = getReferenceDate(),
  limit = 10
): PriorityQueueResult {
  const openOrders = orders.filter((o) => o.stage !== 'DELIVERED');
  const activeOrders: Array<{
    order: EnrichedOrder;
    score: number;
    scoreBreakdown: ScoreFactor[];
    reasons: string[];
    suggestedNextAction: string;
  }> = [];
  const heldOrders: HeldQueueItem[] = [];

  for (const rawOrder of openOrders) {
    const enriched = enrichOrder(rawOrder, referenceDate);

    if (enriched.isOnHold) {
      const holdDetail = enriched.holdReason
        ? `Hold reason: ${enriched.holdReason}`
        : 'Legacy hold missing reason — audit and document reason first';
      heldOrders.push({
        order: enriched,
        reason: holdDetail,
        suggestedNextAction: enriched.holdReason
          ? `Resolve hold ("${enriched.holdReason}") before resuming ${
              enriched.heldFrom ? STAGE_LABELS[enriched.heldFrom] : 'workflow'
            }`
          : 'Review legacy hold, document reason, and contact customer if needed',
      });
      continue;
    }

    const scoreBreakdown: ScoreFactor[] = [];
    const reasons: string[] = [];

    // 1. SLA Urgency (Late, Due Today, Due <= 2 working days, or On Track)
    if (enriched.workingDaysRemaining < 0) {
      const daysOverdue = Math.abs(enriched.workingDaysRemaining);
      const points = 100 + daysOverdue * 15;
      scoreBreakdown.push({
        label: `Late by ${daysOverdue} working day${daysOverdue === 1 ? '' : 's'}`,
        points,
      });
      reasons.push(
        `Overdue by ${daysOverdue} working day${daysOverdue === 1 ? '' : 's'}`
      );
    } else if (enriched.workingDaysRemaining === 0) {
      scoreBreakdown.push({ label: 'Due today', points: 80 });
      reasons.push('SLA due today');
    } else if (enriched.workingDaysRemaining <= 2) {
      const points = enriched.workingDaysRemaining === 1 ? 60 : 50;
      scoreBreakdown.push({
        label: `Due in ${enriched.workingDaysRemaining} working day${
          enriched.workingDaysRemaining === 1 ? '' : 's'
        }`,
        points,
      });
      reasons.push(
        `Due within ${enriched.workingDaysRemaining} working day${
          enriched.workingDaysRemaining === 1 ? '' : 's'
        }`
      );
    } else {
      const points = Math.max(0, 30 - (enriched.workingDaysRemaining - 2) * 3);
      if (points > 0) {
        scoreBreakdown.push({
          label: `Due in ${enriched.workingDaysRemaining} working days`,
          points,
        });
      }
      reasons.push(`${enriched.workingDaysRemaining} working days until SLA due date`);
    }

    // 2. Customer neededBy approaching
    if (enriched.neededBy) {
      const neededWorkingDays = countWorkingDaysBetween(
        referenceDate,
        enriched.neededBy
      );
      if (neededWorkingDays < 0) {
        scoreBreakdown.push({
          label: 'Customer needed-by date passed',
          points: 40,
        });
        reasons.push(`Customer needed-by date (${enriched.neededBy}) has passed`);
      } else if (neededWorkingDays <= 2) {
        scoreBreakdown.push({
          label: `Customer needed-by in ${neededWorkingDays} working day${
            neededWorkingDays === 1 ? '' : 's'
          }`,
          points: 30,
        });
        reasons.push(`Customer needs order by ${enriched.neededBy}`);
      } else if (neededWorkingDays <= 5) {
        scoreBreakdown.push({
          label: `Customer needed-by in ${neededWorkingDays} working days`,
          points: 15,
        });
        reasons.push(`Customer needed-by date approaching (${enriched.neededBy})`);
      }
    }

    // 3. Stage stagnation
    if (enriched.daysInCurrentStage >= 5) {
      scoreBreakdown.push({
        label: `Stagnant in ${enriched.stageLabel} (${enriched.daysInCurrentStage} days)`,
        points: 20,
      });
      reasons.push(
        `In ${enriched.stageLabel} stage for ${enriched.daysInCurrentStage} days`
      );
    } else if (enriched.daysInCurrentStage >= 3) {
      scoreBreakdown.push({
        label: `In ${enriched.stageLabel} for ${enriched.daysInCurrentStage} days`,
        points: 10,
      });
      reasons.push(
        `In ${enriched.stageLabel} stage for ${enriched.daysInCurrentStage} days`
      );
    }

    const totalScore = scoreBreakdown.reduce((sum, item) => sum + item.points, 0);
    const suggestedNextAction = enriched.nextStageLabel
      ? `Advance from ${enriched.stageLabel} to ${enriched.nextStageLabel}`
      : 'Review order status';

    activeOrders.push({
      order: enriched,
      score: totalScore,
      scoreBreakdown,
      reasons,
      suggestedNextAction,
    });
  }

  activeOrders.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.order.dueDate !== b.order.dueDate) {
      return a.order.dueDate.localeCompare(b.order.dueDate);
    }
    if (a.order.receivedOn !== b.order.receivedOn) {
      return a.order.receivedOn.localeCompare(b.order.receivedOn);
    }
    return a.order.reference.localeCompare(b.order.reference);
  });

  heldOrders.sort((a, b) => a.order.dueDate.localeCompare(b.order.dueDate));

  return {
    referenceDate: toIsoDateString(referenceDate),
    totalOpenOrders: openOrders.length,
    recommendedOrders: activeOrders.slice(0, limit).map((item, idx) => ({
      rank: idx + 1,
      ...item,
    })),
    heldOrders,
  };
}
