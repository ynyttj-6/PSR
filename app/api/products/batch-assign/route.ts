import { getPrisma } from "@/lib/db";
import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok, ApiError } from "@/lib/api/response";
import { assignPendingProducts, getOperatorAssignmentLoads } from "@/lib/assignment";

export async function POST() {
  try {
    const admin = await requireUser(["admin"]);
    const db = getPrisma();
    const [products, operators] = await Promise.all([
      db.product.findMany({ where: { status: "pending_assign" }, select: { id: true }, orderBy: { submitTime: "asc" } }),
      getOperatorAssignmentLoads(),
    ]);
    if (!operators.length) throw new ApiError(400, "没有可参与分配的运营人员");
    const assignments = await assignPendingProducts(products.map((product) => product.id), admin.id, "manual_batch");
    return ok({ count: assignments.length });
  } catch (error) { return handleApiError(error); }
}
