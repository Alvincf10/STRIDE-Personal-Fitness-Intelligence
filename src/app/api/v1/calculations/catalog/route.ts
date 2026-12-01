import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import {
  getCalculationEngineVersion,
  listCalculationMetrics,
} from "@/modules/calculation-engine";

export async function GET() {
  const { error } = await requireApiSession();
  if (error) return error;
  return ok({
    calculationEngineVersion: getCalculationEngineVersion(),
    metrics: listCalculationMetrics(),
  });
}
