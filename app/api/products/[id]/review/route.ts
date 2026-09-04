import { getPrisma } from "@/lib/db";
import { requireUser } from "@/lib/api/auth";
import { reviewSchema } from "@/lib/api/schemas";
import { ApiError, handleApiError, ok } from "@/lib/api/response";
import { productInclude, serializeProduct } from "@/lib/api/serialize";
import { notifyUser } from "@/lib/feishu/notify";
import { canRotateAfterRejection, selectNextOperator } from "@/lib/review-rotation";
import { createDevelopmentTrackForApprovedProduct } from "@/lib/development";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const reviewer = await requireUser(["admin", "operator"]);
    const { id } = await params;
    const input = reviewSchema.parse(await request.json());
    const db = getPrisma();
    const existing = await db.product.findUnique({
      where: { id },
      include: { reviews: { select: { reviewerId: true }, orderBy: { roundNumber: "asc" } }, _count: { select: { reviews: true } } },
    });
    if (!existing) throw new ApiError(404, "选品不存在");
    if (reviewer.role === "operator" && existing.reviewerId !== reviewer.id) throw new ApiError(403, "该选品未分配给你");
    if (existing.status !== "pending_review") throw new ApiError(409, "该选品当前不可审核");
    if (input.decision === "redevelop" && existing._count.reviews >= 2) throw new ApiError(409, "已达到最多 3 轮审核，请做出通过或不通过的最终决定");
    const roundNumber = existing._count.reviews + 1;
    const nextReviewer = input.decision === "rejected" && canRotateAfterRejection(roundNumber, reviewer.role)
      ? selectNextOperator(
        await db.user.findMany({ where: { role: "operator", isActive: true }, select: { id: true, name: true, isActive: true } }),
        reviewer.id,
        [...existing.reviews.map((review) => review.reviewerId), reviewer.id],
      )
      : null;
    const autoReassigned = Boolean(nextReviewer);
    // 统一使用 UTC 午夜写入，避免日期在序列化时因时区退回前一天。
    const launchDate = input.launchDate ? new Date(`${input.launchDate}T00:00:00Z`) : null;
    const nextStatus = autoReassigned ? "pending_review" : input.decision === "redevelop" ? "objection_pending" : input.decision;
    const reviewTime = new Date();
    const product = await db.$transaction(async (tx) => {
      await tx.reviewRound.create({ data: { productId: id, roundNumber, reviewerId: reviewer.id, decision: input.decision, comment: input.comment, launchDate: input.decision === "approved" ? launchDate : null, firstBatchQuantity: input.decision === "approved" ? input.firstBatchQuantity : null, marketAnalysis: input.marketAnalysis, competitivenessAnalysis: input.competitivenessAnalysis, alternativeSuggestions: input.alternativeSuggestions, improvementSuggestions: input.decision === "redevelop" ? input.improvementSuggestions : null } });
      if (input.decision === "approved") await createDevelopmentTrackForApprovedProduct(tx, existing, reviewer.id);
      const updated = await tx.product.update({
        where: { id },
        data: {
          status: nextStatus,
          reviewerId: nextReviewer?.id || existing.reviewerId,
          assignTime: autoReassigned ? reviewTime : existing.assignTime,
          latestReviewTime: reviewTime,
          finalDecision: autoReassigned || input.decision === "redevelop" ? null : input.decision,
          launchDate: input.decision === "approved" ? launchDate : null,
          rejectionReason: autoReassigned || input.decision === "approved" ? null : input.comment,
          firstBatchQuantity: input.decision === "approved" ? input.firstBatchQuantity : null,
          marketAnalysis: input.marketAnalysis || null,
          competitivenessAnalysis: input.competitivenessAnalysis || null,
          alternativeSuggestions: input.alternativeSuggestions || null,
        },
        include: productInclude,
      });
      await tx.auditLog.create({ data: { productId: id, operatorId: reviewer.id, action: "review", detail: { round: roundNumber, decision: input.decision, comment: input.comment, autoReassignedTo: nextReviewer?.id || null } } });
      if (nextReviewer) {
        await tx.auditLog.create({ data: { productId: id, operatorId: reviewer.id, action: "auto_reassign_after_rejection", detail: { round: roundNumber, fromReviewerId: reviewer.id, toReviewerId: nextReviewer.id, rotationsUsed: roundNumber } } });
      }
      return updated;
    });
    await notifyUser({
      recipientId: product.submitterId,
      event: "review",
      title: autoReassigned ? "选品进入交叉复核" : "选品审核结果",
      content: autoReassigned
        ? `你的选品 **${product.name}** 第 ${roundNumber} 轮审核不通过，系统已自动转交 **${nextReviewer!.name}** 继续复核。`
        : `你的选品 **${product.name}** 审核结果：${input.decision === "approved" ? "通过-上架" : input.decision === "rejected" ? "不通过" : "驳回-二次开发"}`,
      link: `${process.env.NEXT_PUBLIC_APP_URL}/products`,
      color: autoReassigned ? "orange" : input.decision === "approved" ? "green" : input.decision === "rejected" ? "red" : "orange",
    });
    if (nextReviewer) {
      await notifyUser({ recipientId: nextReviewer.id, event: "auto_reassign", title: "不通过选品自动转交", content: `选品 **${product.name}** 上一轮审核不通过，系统已自动转交给你进行第 ${roundNumber + 1} 轮复核。`, link: `${process.env.NEXT_PUBLIC_APP_URL}/review`, color: "orange" });
    }
    return ok(serializeProduct(product));
  } catch (error) { return handleApiError(error); }
}
