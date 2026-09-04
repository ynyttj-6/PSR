const assignmentAssert: typeof import("node:assert/strict") = require("node:assert/strict");
const rankingModule: typeof import("../lib/assignment-ranking") = require("../lib/assignment-ranking.ts");
const { rankAssignmentCandidates, selectAssignmentCandidate } = rankingModule;

const candidates = [
  { id: "operator-c", name: "运营丙", pendingReviewCount: 1, reviewedLast7Days: 0, averageDailyReviews: 0 },
  { id: "operator-a", name: "运营甲", pendingReviewCount: 0, reviewedLast7Days: 14, averageDailyReviews: 2 },
  { id: "operator-b", name: "运营乙", pendingReviewCount: 0, reviewedLast7Days: 7, averageDailyReviews: 1 },
];

assignmentAssert.equal(selectAssignmentCandidate(candidates)?.id, "operator-b", "待审量相同时应优先近 7 日平均审核量较少者");
assignmentAssert.deepEqual(rankAssignmentCandidates(candidates).map((item) => item.id), ["operator-b", "operator-a", "operator-c"], "当前待审量必须是第一排序条件");

const balanced = candidates.map((item) => ({ ...item, pendingReviewCount: 0, averageDailyReviews: 0, reviewedLast7Days: 0 }));
assignmentAssert.deepEqual(rankAssignmentCandidates(balanced).map((item) => item.name), ["运营丙", "运营甲", "运营乙"].sort((left, right) => left.localeCompare(right, "zh-CN")), "完全并列时应使用稳定的姓名顺序");

const sequential = [
  { id: "one", name: "甲", pendingReviewCount: 0, reviewedLast7Days: 0, averageDailyReviews: 0 },
  { id: "two", name: "乙", pendingReviewCount: 0, reviewedLast7Days: 0, averageDailyReviews: 0 },
];
const first = selectAssignmentCandidate(sequential)!;
first.pendingReviewCount += 1;
const second = selectAssignmentCandidate(sequential)!;
assignmentAssert.notEqual(first.id, second.id, "批量分配时应在每次分配后更新待审量，避免任务集中到同一人");

console.log("Assignment ranking checks passed (4 scenarios).");
