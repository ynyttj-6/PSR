export interface OperatorAssignmentLoad {
  id: string;
  name: string;
  pendingReviewCount: number;
  reviewedLast7Days: number;
  averageDailyReviews: number;
}

/**
 * 分配优先级：当前待审任务量较少者优先，其次为近 7 日平均每日审核量较少者。
 * 两项均相同时使用姓名和 ID，保证结果稳定、可审计。
 */
export function rankAssignmentCandidates<T extends OperatorAssignmentLoad>(operators: T[]) {
  return [...operators].sort((left, right) =>
    left.pendingReviewCount - right.pendingReviewCount
    || left.averageDailyReviews - right.averageDailyReviews
    || left.name.localeCompare(right.name, "zh-CN")
    || left.id.localeCompare(right.id),
  );
}

export function selectAssignmentCandidate<T extends OperatorAssignmentLoad>(operators: T[]) {
  return rankAssignmentCandidates(operators)[0] || null;
}
