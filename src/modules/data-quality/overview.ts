import { getDataQualityOverviewFromSnapshot } from "@/modules/data-quality/snapshot";

export async function getDataQualityOverview() {
  return getDataQualityOverviewFromSnapshot();
}
