export type DevelopmentStageValue = "PENDING" | "QUOTING" | "DESIGNING" | "SAMPLING" | "PURCHASING" | "INBOUND" | "READY_TO_SHIP" | "IN_TRANSIT" | "LISTED" | "ON_HOLD" | "DROPPED";

export const DEVELOPMENT_STAGE_ORDER: DevelopmentStageValue[] = [
  "PENDING", "QUOTING", "DESIGNING", "SAMPLING", "PURCHASING",
  "INBOUND", "READY_TO_SHIP", "IN_TRANSIT", "LISTED",
];

export const DEVELOPMENT_SLA_DAYS: Partial<Record<DevelopmentStageValue, number>> = {
  PENDING: 2,
  QUOTING: 5,
  DESIGNING: 5,
  SAMPLING: 5,
  PURCHASING: 30,
  INBOUND: 3,
  READY_TO_SHIP: 3,
  IN_TRANSIT: 30,
};

export function calculateDevelopmentSla(track: { stage: DevelopmentStageValue; stageEnteredAt: Date; expectedDeliveryDate: Date | null; kpiReviewDate: Date | null; frozenAt: Date | null }, now = new Date()) {
  if (track.frozenAt || track.stage === "ON_HOLD" || track.stage === "DROPPED") {
    return { daysInStage: Math.max(0, Math.floor((now.getTime() - track.stageEnteredAt.getTime()) / 86_400_000)), slaLimitDays: undefined, slaState: "paused" as const };
  }
  const daysInStage = Math.max(0, Math.floor((now.getTime() - track.stageEnteredAt.getTime()) / 86_400_000));
  if (track.stage === "LISTED") {
    const overdue = Boolean(track.kpiReviewDate && now.getTime() > track.kpiReviewDate.getTime());
    return { daysInStage, slaLimitDays: undefined, slaState: overdue ? "overdue" as const : "normal" as const };
  }
  if (track.stage === "PURCHASING" && track.expectedDeliveryDate) {
    const deadline = new Date(track.expectedDeliveryDate.getTime() + 3 * 86_400_000);
    return { daysInStage, slaLimitDays: Math.max(0, Math.ceil((deadline.getTime() - track.stageEnteredAt.getTime()) / 86_400_000)), slaState: now > deadline ? "overdue" as const : "normal" as const };
  }
  const slaLimitDays = DEVELOPMENT_SLA_DAYS[track.stage];
  return { daysInStage, slaLimitDays, slaState: slaLimitDays !== undefined && daysInStage > slaLimitDays ? "overdue" as const : "normal" as const };
}
