const developmentAssert: typeof import("node:assert/strict") = require("node:assert/strict");
const developmentModule: typeof import("../lib/development-rules") = require("../lib/development-rules.ts");
const { calculateDevelopmentSla, DEVELOPMENT_STAGE_ORDER } = developmentModule;

const now = new Date("2026-09-04T08:00:00Z");
const base = {
  stageEnteredAt: new Date("2026-09-01T08:00:00Z"),
  expectedDeliveryDate: null,
  kpiReviewDate: null,
  frozenAt: null,
};

developmentAssert.deepEqual(calculateDevelopmentSla({ ...base, stage: "PENDING" }, now), {
  daysInStage: 3,
  slaLimitDays: 2,
  slaState: "overdue",
}, "待启动超过 2 天应标记超时");

developmentAssert.equal(calculateDevelopmentSla({ ...base, stage: "QUOTING" }, now).slaState, "normal", "询价第 3 天仍在 5 天 SLA 内");
developmentAssert.equal(calculateDevelopmentSla({ ...base, stage: "ON_HOLD" }, now).slaState, "paused", "搁置项目应暂停 SLA");
developmentAssert.equal(calculateDevelopmentSla({ ...base, stage: "LISTED", kpiReviewDate: new Date("2026-09-03T08:00:00Z") }, now).slaState, "overdue", "上架后超过销量复核日应标记超时");
developmentAssert.equal(calculateDevelopmentSla({ ...base, stage: "PURCHASING", expectedDeliveryDate: new Date("2026-09-01T08:00:00Z") }, now).slaState, "normal", "采购交期提供 3 天缓冲期");
developmentAssert.deepEqual(DEVELOPMENT_STAGE_ORDER.slice(0, 3), ["PENDING", "QUOTING", "DESIGNING"], "主链阶段顺序必须稳定");

console.log("Development tracking checks passed (6 scenarios).");
