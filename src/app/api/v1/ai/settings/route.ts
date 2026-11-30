import { z } from "zod";
import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { aiFail } from "@/modules/ai/http";
import { getAISettingsView, updateAISettings } from "@/modules/ai/settings";

const updateSchema = z.object({
  enabled: z.boolean().optional(),
  model: z.string().min(1).max(120).optional(),
  baseUrl: z.string().max(300).nullable().optional(),
  language: z.enum(["id", "en"]).optional(),
  dailyTokenLimit: z.number().int().positive().nullable().optional(),
  apiKey: z.string().max(500).optional(),
  clearApiKey: z.boolean().optional(),
});

export async function GET() {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    return ok(await getAISettingsView());
  } catch (err) {
    return aiFail(err);
  }
}

export async function PUT(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  const json = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(json);
  if (!parsed.success) {
    return fail(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid AI settings payload."
    );
  }
  try {
    return ok(await updateAISettings(parsed.data));
  } catch (err) {
    return aiFail(err);
  }
}
