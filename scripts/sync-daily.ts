/**
 * One-shot daily Garmin sync (activities + health).
 * Intended for cron: 0 0 * * * (TZ=Asia/Jakarta)
 *
 * Run: npm run sync:daily
 * (loads .env via tsx --env-file=.env)
 */
import mongoose from "mongoose";
import { runSyncBlocking } from "../src/modules/synchronization/service";

async function tick(type: "activities" | "health") {
  const started = new Date().toISOString();
  try {
    const result = await runSyncBlocking(type);
    console.log(
      JSON.stringify({
        at: started,
        type,
        status: result.status,
        jobId: result.jobId,
        errorCode: result.errorCode ?? null,
      })
    );
    return result.status === "success";
  } catch (error) {
    console.error(
      JSON.stringify({
        at: started,
        type,
        status: "failed",
        message: error instanceof Error ? error.message : String(error),
      })
    );
    return false;
  }
}

async function main() {
  console.log(
    JSON.stringify({
      message: "STRIDE daily sync started",
      at: new Date().toISOString(),
    })
  );
  const activitiesOk = await tick("activities");
  const healthOk = await tick("health");
  await mongoose.disconnect().catch(() => undefined);
  process.exit(activitiesOk && healthOk ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
