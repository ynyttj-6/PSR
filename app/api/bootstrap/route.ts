import { getPrisma } from "@/lib/db";
import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { productInclude, serializeProduct, serializeUser } from "@/lib/api/serialize";
import { formatChinaDateTime } from "@/lib/time";
import { processDevelopmentSlaReminders } from "@/lib/development-reminders";

const INITIAL_NOTICE_LIMIT = 12;

export async function GET() {
  try {
    const currentUser = await requireUser();
    void processDevelopmentSlaReminders().catch((error) => console.error("development SLA reminder failed", error));
    const db = getPrisma();
    const where = currentUser.role === "operator"
      ? { OR: [{ reviewerId: currentUser.id }, { reviews: { some: { reviewerId: currentUser.id } } }] }
      : {};
    const [products, notices, totalProducts, allUsers] = await Promise.all([
      db.product.findMany({ where, include: productInclude, orderBy: { submitTime: "desc" } }),
      db.notificationLog.findMany({ where: currentUser.role === "admin" ? {} : { recipientId: currentUser.id }, include: { recipient: true }, orderBy: { createdAt: "desc" }, take: INITIAL_NOTICE_LIMIT }),
      db.product.count({ where }),
      db.user.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    ]);
    const visibleUserIds = new Set<string>([currentUser.id]);
    products.forEach((product) => {
      visibleUserIds.add(product.submitterId);
      if (product.reviewerId) visibleUserIds.add(product.reviewerId);
      product.reviews.forEach((review) => visibleUserIds.add(review.reviewerId));
      product.objections.forEach((objection) => visibleUserIds.add(objection.submitterId));
      product.developmentTracks.forEach((track) => {
        if (track.assigneeId) visibleUserIds.add(track.assigneeId);
        track.events.forEach((event) => visibleUserIds.add(event.operatorId));
      });
    });
    const users = currentUser.role === "admin" ? allUsers : allUsers.filter((user) => visibleUserIds.has(user.id));
    return ok({
      currentUser: serializeUser(currentUser),
      users: users.map((user) => {
        const serialized = serializeUser(user);
        return currentUser.role === "admin" || user.id === currentUser.id
          ? serialized
          : { ...serialized, account: "", feishuUserId: undefined };
      }),
      products: products.map(serializeProduct),
      notices: notices.map((item) => ({ id: item.id, target: item.recipient?.name || "系统", event: item.event, content: item.content, time: formatChinaDateTime(item.createdAt), status: item.status, success: item.status === "success" })),
      meta: { totalProducts, loadedProducts: products.length },
    });
  } catch (error) { return handleApiError(error); }
}
