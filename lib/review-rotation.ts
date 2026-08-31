export const MAX_REJECTION_ROTATIONS = 2;

type OperatorCandidate = {
  id: string;
  name: string;
  isActive: boolean;
};

export function canRotateAfterRejection(roundNumber: number, reviewerRole: string) {
  return reviewerRole === "operator" && roundNumber <= MAX_REJECTION_ROTATIONS;
}

export function selectNextOperator(
  operators: OperatorCandidate[],
  currentReviewerId: string,
  reviewedReviewerIds: Iterable<string>,
) {
  const reviewed = new Set(reviewedReviewerIds);
  const eligible = operators
    .filter((operator) => operator.isActive && operator.id !== currentReviewerId)
    .sort((left, right) => left.name.localeCompare(right.name, "zh-CN") || left.id.localeCompare(right.id));

  return eligible.find((operator) => !reviewed.has(operator.id)) || eligible[0] || null;
}
