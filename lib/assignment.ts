import { getPrisma } from "@/lib/db";
import { notifyUser } from "@/lib/feishu/notify";
import { selectAssignmentCandidate, type OperatorAssignmentLoad } from "@/lib/assignment-ranking";

export const AUTO_ASSIGNMENT_SETTING_KEY = "assignment.auto_assign_enabled";

export async function isAutoAssignmentEnabled() {
  const setting = await getPrisma().systemSetting.findUnique({ where: { key: AUTO_ASSIGNMENT_SETTING_KEY } });
  return setting?.value === true;
}

export async function setAutoAssignmentEnabled(enabled: boolean) {
  return getPrisma().systemSetting.upsert({
    where: { key: AUTO_ASSIGNMENT_SETTING_KEY },
    create: { key: AUTO_ASSIGNMENT_SETTING_KEY, value: enabled },
    update: { value: enabled },
  });
}

export async function getOperatorAssignmentLoads(now = new Date()): Promise<OperatorAssignmentLoad[]> {
  const db = getPrisma();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
  const [operators, pendingGroups, reviewGroups] = await Promise.all([
    db.user.findMany({ where: { role: "operator", isActive: true }, select: { id: true, name: true } }),
    db.product.groupBy({ by: ["reviewerId"], where: { status: "pending_review", reviewerId: { not: null } }, _count: { _all: true } }),
    db.reviewRound.groupBy({ by: ["reviewerId"], where: { createdAt: { gte: sevenDaysAgo, lte: now } }, _count: { _all: true } }),
  ]);
  const pendingByReviewer = new Map(pendingGroups.map((group) => [group.reviewerId, group._count._all]));
  const reviewedByReviewer = new Map(reviewGroups.map((group) => [group.reviewerId, group._count._all]));
  return operators.map((operator) => {
    const reviewedLast7Days = reviewedByReviewer.get(operator.id) || 0;
    return {
      ...operator,
      pendingReviewCount: pendingByReviewer.get(operator.id) || 0,
      reviewedLast7Days,
      averageDailyReviews: Number((reviewedLast7Days / 7).toFixed(2)),
    };
  });
}

type AssignmentSource = "submission" | "settings_enabled" | "manual_batch" | "import";
let assignmentQueue: Promise<void> = Promise.resolve();

async function assignPendingProductsNow(productIds: string[], actorId: string, source: AssignmentSource) {
  if (!productIds.length) return [];
  const db = getPrisma();
  const loads = await getOperatorAssignmentLoads();
  if (!loads.length) return [];
  const assignments: Array<{ product: { id: string; name: string }; reviewer: OperatorAssignmentLoad }> = [];

  await db.$transaction(async (tx) => {
    for (const productId of productIds) {
      const existing = await tx.product.findUnique({ where: { id: productId }, select: { id: true, status: true } });
      if (!existing || existing.status !== "pending_assign") continue;
      const reviewer = selectAssignmentCandidate(loads);
      if (!reviewer) break;
      const assignedAt = new Date();
      const product = await tx.product.update({
        where: { id: productId },
        data: { reviewerId: reviewer.id, status: "pending_review", assignTime: assignedAt },
        select: { id: true, name: true },
      });
      await tx.auditLog.create({
        data: {
          productId,
          operatorId: actorId,
          action: "auto_assign",
          detail: {
            source,
            reviewerId: reviewer.id,
            reviewerName: reviewer.name,
            pendingReviewCountBefore: reviewer.pendingReviewCount,
            reviewedLast7Days: reviewer.reviewedLast7Days,
            averageDailyReviews: reviewer.averageDailyReviews,
            algorithm: "pending_review_count_asc,average_daily_reviews_7d_asc",
          },
        },
      });
      assignments.push({ product, reviewer: { ...reviewer } });
      reviewer.pendingReviewCount += 1;
    }
  });

  await Promise.all(assignments.map(({ product, reviewer }) => notifyUser({
    recipientId: reviewer.id,
    event: "auto_assign",
    title: "新选品已自动分配给你",
    content: `系统已根据当前待审任务量和近 7 日审核量，将选品 **${product.name}** 自动分配给你。`,
    link: `${process.env.NEXT_PUBLIC_APP_URL}/review`,
    color: "blue",
  })));
  return assignments;
}

export function assignPendingProducts(productIds: string[], actorId: string, source: AssignmentSource) {
  const operation = assignmentQueue.catch(() => undefined).then(() => assignPendingProductsNow(productIds, actorId, source));
  assignmentQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function autoAssignSubmittedProduct(productId: string, actorId: string) {
  if (!(await isAutoAssignmentEnabled())) return false;
  return (await assignPendingProducts([productId], actorId, "submission")).length > 0;
}
