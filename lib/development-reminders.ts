import { getPrisma } from "@/lib/db";
import { calculateDevelopmentSla } from "@/lib/development-rules";
import { notifyUser } from "@/lib/feishu/notify";
import { formatChinaDate } from "@/lib/time";

const stageLabels: Record<string, string> = {
  PENDING: "待启动", QUOTING: "询价中", DESIGNING: "设计中", SAMPLING: "打样中",
  PURCHASING: "采购生产中", INBOUND: "收货质检", READY_TO_SHIP: "待发运",
  IN_TRANSIT: "发运中", LISTED: "销量复核",
};

let reminderQueue: Promise<void> | null = null;
let processedDate = "";

async function runDevelopmentSlaReminders(now = new Date()) {
  const dateKey = formatChinaDate(now);
  if (processedDate === dateKey) return;
  const db = getPrisma();
  const startOfChinaDay = new Date(`${dateKey}T00:00:00+08:00`);
  const tracks = await db.developmentTrack.findMany({
    where: { frozenAt: null, stage: { notIn: ["ON_HOLD", "DROPPED"] } },
    include: { product: { select: { code: true, name: true, reviewerId: true } } },
  });
  for (const track of tracks) {
    const sla = calculateDevelopmentSla(track, now);
    if (sla.slaState !== "overdue") continue;
    const recipients = track.stage === "PENDING"
      ? [track.product.reviewerId]
      : [track.assigneeId, track.product.reviewerId];
    for (const recipientId of new Set(recipients.filter((value): value is string => Boolean(value)))) {
      const alreadySent = await db.notificationLog.findFirst({
        where: { recipientId, event: "development_sla_remind", createdAt: { gte: startOfChinaDay }, content: { contains: `[${track.product.code}]` } },
        select: { id: true },
      });
      if (alreadySent) continue;
      await notifyUser({
        recipientId,
        event: "development_sla_remind",
        title: "产品开发进度超时提醒",
        content: `[${track.product.code}] 产品 **${track.product.name}** 当前处于“${stageLabels[track.stage] || track.stage}”，已停留 ${sla.daysInStage} 天，请及时更新进度或说明阻塞原因。`,
        link: `${process.env.NEXT_PUBLIC_APP_URL}/development`,
        color: "orange",
      });
    }
  }
  processedDate = dateKey;
}

export function processDevelopmentSlaReminders() {
  if (!reminderQueue) reminderQueue = runDevelopmentSlaReminders().finally(() => { reminderQueue = null; });
  return reminderQueue;
}
