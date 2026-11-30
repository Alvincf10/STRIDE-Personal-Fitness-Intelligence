import { z } from "zod";
import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { createPlanProposal, listPlanProposals } from "@/modules/ai/adaptive";
import { aiFail, enforceRateLimit } from "@/modules/ai/http";

const createSchema = z.object({
  goalId: z.string().min(1),
  language: z.enum(["id", "en"]).optional(),
});

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  const url = new URL(request.url);
  const goalId = url.searchParams.get("goalId") ?? undefined;
  const statusParam = url.searchParams.get("status");
  const status =
    statusParam === "proposed" ||
    statusParam === "approved" ||
    statusParam === "rejected"
      ? statusParam
      : undefined;
  try {
    return ok(await listPlanProposals({ goalId, status }));
  } catch (err) {
    return aiFail(err);
  }
}

export async function POST(request: Request) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const limited = enforceRateLimit(
    `ai:proposal:${session!.username}`,
    6,
    60_000
  );
  if (limited) return limited;

  const json = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return fail(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid proposal payload."
    );
  }
  try {
    return ok(await createPlanProposal(parsed.data), { status: 201 });
  } catch (err) {
    return aiFail(err);
  }
}
