import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import { aiFail } from "@/modules/ai/http";
import { getAISettingsView } from "@/modules/ai/settings";

export async function GET() {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const settings = await getAISettingsView();
    return ok(settings.usage);
  } catch (err) {
    return aiFail(err);
  }
}
