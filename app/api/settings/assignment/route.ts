import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { getPrisma } from "@/lib/db";
import { handleApiError, ok } from "@/lib/api/response";
import { assignPendingProducts, getOperatorAssignmentLoads, isAutoAssignmentEnabled, setAutoAssignmentEnabled } from "@/lib/assignment";
import { rankAssignmentCandidates } from "@/lib/assignment-ranking";

const assignmentSettingSchema = z.object({ enabled: z.boolean() });

async function responseData(assignedCount = 0) {
  const [enabled, operators] = await Promise.all([isAutoAssignmentEnabled(), getOperatorAssignmentLoads()]);
  return { enabled, assignedCount, operators: rankAssignmentCandidates(operators) };
}

export async function GET() {
  try {
    await requireUser(["admin"]);
    return ok(await responseData());
  } catch (error) { return handleApiError(error); }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireUser(["admin"]);
    const { enabled } = assignmentSettingSchema.parse(await request.json());
    await setAutoAssignmentEnabled(enabled);
    let assignedCount = 0;
    if (enabled) {
      const pending = await getPrisma().product.findMany({ where: { status: "pending_assign" }, select: { id: true }, orderBy: { submitTime: "asc" } });
      assignedCount = (await assignPendingProducts(pending.map((product) => product.id), admin.id, "settings_enabled")).length;
    }
    return ok(await responseData(assignedCount));
  } catch (error) { return handleApiError(error); }
}
