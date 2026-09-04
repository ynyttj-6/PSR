import type { Prisma } from "@/lib/generated/prisma/client";
import { formatChinaDate, formatChinaDateTime } from "@/lib/time";
export { calculateDevelopmentSla, DEVELOPMENT_SLA_DAYS, DEVELOPMENT_STAGE_ORDER } from "@/lib/development-rules";
import { calculateDevelopmentSla } from "@/lib/development-rules";

export const developmentTrackInclude = {
  events: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.DevelopmentTrackInclude;

export type DevelopmentTrackRecord = Prisma.DevelopmentTrackGetPayload<{ include: typeof developmentTrackInclude }>;

function date(value: Date | null | undefined) {
  return value ? formatChinaDate(value) : undefined;
}

function dateTime(value: Date | null | undefined) {
  return value ? formatChinaDateTime(value) : undefined;
}

function decimal(value: { toString(): string } | null | undefined) {
  return value == null ? undefined : Number(value);
}

export function serializeDevelopmentTrack(track: DevelopmentTrackRecord) {
  const sla = calculateDevelopmentSla(track);
  return {
    id: track.id,
    productId: track.productId,
    revision: track.revision,
    stage: track.stage,
    resumeStage: track.resumeStage || undefined,
    assigneeId: track.assigneeId || undefined,
    instruction: track.instruction || undefined,
    referenceAsin: track.referenceAsin || undefined,
    targetPrice: decimal(track.targetPrice),
    styleRequirement: track.styleRequirement || undefined,
    targetQuantity: track.targetQuantity ?? undefined,
    sampleConclusion: track.sampleConclusion || undefined,
    complianceConclusion: track.complianceConclusion || undefined,
    orderNumber: track.orderNumber || undefined,
    purchaseDate: date(track.purchaseDate),
    expectedDeliveryDate: date(track.expectedDeliveryDate),
    productionNote: track.productionNote || undefined,
    receivedQuantity: track.receivedQuantity ?? undefined,
    qualityInspectionResult: track.qualityInspectionResult || undefined,
    shippingMethod: track.shippingMethod || undefined,
    freightForwarder: track.freightForwarder || undefined,
    trackingNumber: track.trackingNumber || undefined,
    estimatedWarehouseDate: date(track.estimatedWarehouseDate),
    asin: track.asin || undefined,
    listingUrl: track.listingUrl || undefined,
    actualLaunchDate: date(track.actualLaunchDate),
    actualFirstBatchQty: track.actualFirstBatchQty ?? undefined,
    kpiMonthlySalesGoal: track.kpiMonthlySalesGoal ?? undefined,
    kpiReviewDate: date(track.kpiReviewDate),
    latestSalesQty: track.latestSalesQty ?? undefined,
    kpiPassed: track.kpiPassed ?? undefined,
    holdReason: track.holdReason || undefined,
    droppedReasonCategory: track.droppedReasonCategory || undefined,
    droppedReason: track.droppedReason || undefined,
    stageEnteredAt: dateTime(track.stageEnteredAt)!,
    startedAt: dateTime(track.startedAt)!,
    listedAt: dateTime(track.listedAt),
    frozenAt: dateTime(track.frozenAt),
    updatedAt: dateTime(track.updatedAt)!,
    ...sla,
    events: track.events.map((event) => ({
      id: event.id,
      fromStage: event.fromStage || undefined,
      toStage: event.toStage,
      note: event.note || undefined,
      operatorId: event.operatorId,
      createdAt: dateTime(event.createdAt)!,
    })),
  };
}

export async function createDevelopmentTrackForApprovedProduct(
  tx: Prisma.TransactionClient,
  product: { id: string; revision: number; submitterId: string },
  operatorId: string,
  note = "审核通过，系统自动创建开发跟踪档案",
) {
  const existing = await tx.developmentTrack.findUnique({ where: { productId_revision: { productId: product.id, revision: product.revision } } });
  if (existing) {
    if (existing.frozenAt) {
      const reactivated = await tx.developmentTrack.update({ where: { id: existing.id }, data: { frozenAt: null, stageEnteredAt: new Date() } });
      await tx.developmentTrackEvent.create({ data: { trackId: existing.id, fromStage: existing.stage, toStage: existing.stage, note: `${note}；恢复此前冻结的开发档案`, operatorId } });
      await tx.auditLog.create({ data: { productId: product.id, operatorId, action: "development_reactivated", detail: { trackId: existing.id, revision: product.revision, stage: existing.stage } } });
      return reactivated;
    }
    return existing;
  }
  const created = await tx.developmentTrack.create({
    data: {
      productId: product.id,
      revision: product.revision,
      assigneeId: product.submitterId,
      events: { create: { toStage: "PENDING", note, operatorId } },
    },
  });
  await tx.auditLog.create({ data: { productId: product.id, operatorId, action: "development_created", detail: { trackId: created.id, revision: product.revision, stage: "PENDING" } } });
  return created;
}

export async function freezeDevelopmentTrackForRevision(
  tx: Prisma.TransactionClient,
  product: { id: string; revision: number },
  operatorId: string,
  note: string,
) {
  const track = await tx.developmentTrack.findUnique({ where: { productId_revision: { productId: product.id, revision: product.revision } } });
  if (!track || track.frozenAt) return null;
  const frozenAt = new Date();
  await tx.developmentTrack.update({ where: { id: track.id }, data: { frozenAt } });
  await tx.developmentTrackEvent.create({ data: { trackId: track.id, fromStage: track.stage, toStage: track.stage, note, operatorId } });
  await tx.auditLog.create({ data: { productId: product.id, operatorId, action: "development_frozen", detail: { trackId: track.id, revision: product.revision, stage: track.stage, reason: note } } });
  return track;
}
