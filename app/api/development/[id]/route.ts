import type { DevelopmentStage, Prisma } from "@/lib/generated/prisma/client";
import { requireUser } from "@/lib/api/auth";
import { ApiError, handleApiError, ok } from "@/lib/api/response";
import { developmentUpdateSchema } from "@/lib/api/schemas";
import { DEVELOPMENT_STAGE_ORDER, developmentTrackInclude, serializeDevelopmentTrack } from "@/lib/development";
import { getPrisma } from "@/lib/db";
import { notifyUser } from "@/lib/feishu/notify";

const criticalStages = new Set<DevelopmentStage>(["LISTED", "ON_HOLD", "DROPPED"]);
const dateFields = ["purchaseDate", "expectedDeliveryDate", "estimatedWarehouseDate", "actualLaunchDate", "kpiReviewDate"] as const;
const directFields = [
  "instruction", "referenceAsin", "targetPrice", "styleRequirement", "targetQuantity",
  "sampleConclusion", "complianceConclusion", "orderNumber", "productionNote",
  "receivedQuantity", "qualityInspectionResult", "shippingMethod", "freightForwarder",
  "trackingNumber", "asin", "listingUrl", "actualFirstBatchQty", "kpiMonthlySalesGoal",
  "latestSalesQty", "kpiPassed", "holdReason", "droppedReasonCategory", "droppedReason",
] as const;

function chinaDate(value: string | null | undefined) {
  return value ? new Date(`${value}T00:00:00Z`) : null;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = developmentUpdateSchema.parse(await request.json());
    const db = getPrisma();
    const track = await db.developmentTrack.findUnique({
      where: { id },
      include: {
        product: { include: { reviews: { select: { reviewerId: true } } } },
        ...developmentTrackInclude,
      },
    });
    if (!track) throw new ApiError(404, "开发跟踪单不存在");
    const participated = track.product.reviewerId === user.id || track.product.reviews.some((review) => review.reviewerId === user.id);
    const canOperate = user.role === "admin"
      || (user.role === "developer" && (track.assigneeId === user.id || track.product.submitterId === user.id))
      || (user.role === "operator" && participated);
    if (!canOperate) throw new ApiError(403, "无权操作该开发跟踪单");
    if (track.frozenAt) throw new ApiError(409, "该版本开发档案已冻结，只能查看历史记录");
    if (input.assigneeId !== undefined && user.role !== "admin") throw new ApiError(403, "只有管理员可以重指派开发执行人");
    if (input.instruction !== undefined && user.role === "developer") throw new ApiError(403, "上新指令只能由运营或管理员下达");

    if (input.assigneeId) {
      const assignee = await db.user.findFirst({ where: { id: input.assigneeId, role: "developer", isActive: true }, select: { id: true } });
      if (!assignee) throw new ApiError(400, "执行人必须是在岗开发人员");
    }

    const targetStage = input.stage || track.stage;
    const stageChanged = targetStage !== track.stage;
    if (stageChanged) {
      if (!input.note || input.note.trim().length < 2) throw new ApiError(400, "阶段变更时必须填写进度备注");
      if (criticalStages.has(targetStage) && !input.confirm) throw new ApiError(400, "该阶段变更需要二次确认");
      if (user.role === "developer" && (targetStage === "ON_HOLD" || targetStage === "DROPPED")) throw new ApiError(403, "搁置或放弃需要运营或管理员确认");
      if (track.stage === "DROPPED" && user.role !== "admin") throw new ApiError(409, "已放弃的开发档案只能由管理员纠错");
      if (track.stage === "ON_HOLD" && user.role !== "admin" && targetStage !== track.resumeStage && targetStage !== "DROPPED") throw new ApiError(409, "搁置项目只能恢复到原阶段或转为放弃");
      const fromIndex = DEVELOPMENT_STAGE_ORDER.indexOf(track.stage);
      const toIndex = DEVELOPMENT_STAGE_ORDER.indexOf(targetStage);
      if (fromIndex >= 0 && toIndex >= 0 && toIndex < fromIndex && user.role !== "admin") throw new ApiError(409, "开发阶段不允许回退，请联系管理员纠错");
    }

    const merged = { ...track, ...input };
    if (track.stage === "PENDING" && targetStage !== "PENDING" && !merged.instruction?.trim()) throw new ApiError(400, "离开待启动阶段前必须填写运营上新指令");
    if (targetStage === "LISTED") {
      if (!merged.asin?.trim() || !merged.listingUrl?.trim() || !merged.actualLaunchDate || !merged.actualFirstBatchQty) {
        throw new ApiError(400, "进入已上架阶段前必须填写 ASIN、FBA 链接、实际上架日和首批实发数");
      }
    }
    if (targetStage === "ON_HOLD" && !merged.holdReason?.trim()) throw new ApiError(400, "转入搁置观望必须填写原因");
    if (targetStage === "DROPPED" && (!merged.droppedReasonCategory || !merged.droppedReason?.trim())) throw new ApiError(400, "放弃终止必须填写原因分类和具体说明");

    const data: Prisma.DevelopmentTrackUncheckedUpdateInput = {};
    for (const field of directFields) if (input[field] !== undefined) (data as Record<string, unknown>)[field] = input[field] === "" ? null : input[field];
    for (const field of dateFields) if (input[field] !== undefined) (data as Record<string, unknown>)[field] = chinaDate(input[field]);
    if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId;
    if (stageChanged) {
      data.stage = targetStage;
      data.stageEnteredAt = new Date();
      data.resumeStage = targetStage === "ON_HOLD" ? track.stage : track.stage === "ON_HOLD" ? null : track.resumeStage;
      if (targetStage === "LISTED" && !track.listedAt) data.listedAt = new Date();
    }

    const trackedFields: Array<keyof typeof input> = [...directFields, ...dateFields, "assigneeId"];
    const changedFields = trackedFields.filter((field) => input[field] !== undefined);
    const updated = await db.$transaction(async (tx) => {
      const saved = await tx.developmentTrack.update({ where: { id }, data, include: developmentTrackInclude });
      if (stageChanged) await tx.developmentTrackEvent.create({ data: { trackId: id, fromStage: track.stage, toStage: targetStage, note: input.note, operatorId: user.id } });
      await tx.auditLog.create({ data: { productId: track.productId, operatorId: user.id, action: stageChanged ? "development_stage_change" : "development_update", detail: { trackId: id, revision: track.revision, fromStage: track.stage, toStage: targetStage, fields: changedFields, note: input.note || null } } });
      return stageChanged ? tx.developmentTrack.findUniqueOrThrow({ where: { id: saved.id }, include: developmentTrackInclude }) : saved;
    });

    const recipients = new Set([track.product.submitterId, input.assigneeId || track.assigneeId, track.product.reviewerId].filter((recipient): recipient is string => Boolean(recipient) && recipient !== user.id));
    if (stageChanged || input.instruction !== undefined) await Promise.all([...recipients].map((recipientId) => notifyUser({
      recipientId,
      event: input.instruction !== undefined && !stageChanged ? "development_instruction" : "development_stage_change",
      title: stageChanged ? "产品开发阶段已更新" : "收到产品上新指令",
      content: stageChanged ? `产品 **${track.product.name}** 已从 ${track.stage} 推进至 ${targetStage}。` : `产品 **${track.product.name}** 的上新指令已更新，请及时查看。`,
      link: `${process.env.NEXT_PUBLIC_APP_URL}/development`,
      color: targetStage === "DROPPED" ? "red" : targetStage === "ON_HOLD" ? "orange" : targetStage === "LISTED" ? "green" : "blue",
    })));
    return ok(serializeDevelopmentTrack(updated));
  } catch (error) { return handleApiError(error); }
}
