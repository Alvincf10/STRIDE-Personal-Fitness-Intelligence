/**
 * Phase 0: probe whether Garmin Personal API exposes workout read/write.
 * Safe: GET-only probes + one OPTIONS/HEAD where useful. No workout creation.
 */
import {
  createAuthenticatedAdapter,
  persistAdapterToken,
} from "../src/modules/garmin/connection-service";

type ProbeResult = {
  path: string;
  method: string;
  status: number | "error";
  note: string;
};

async function probeGet(
  baseUrl: string,
  token: string,
  path: string
): Promise<ProbeResult> {
  const url = `${baseUrl.replace(/\/$/, "")}${path}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });
    const text = await res.text();
    const head = text.slice(0, 180).replace(/\s+/g, " ");
    return {
      path,
      method: "GET",
      status: res.status,
      note: head || `(empty body)`,
    };
  } catch (error) {
    return {
      path,
      method: "GET",
      status: "error",
      note: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  const { adapter, conn } = await createAuthenticatedAdapter();
  const token = await adapter.obtainToken();
  await persistAdapterToken(conn._id, adapter);

  const baseUrl =
    process.env.GARMIN_API_BASE_URL ?? "https://personal.connectapi.garmin.com";

  const paths = [
    "/workout-service/workout",
    "/workout-service/workouts",
    "/workout-service/workout/list",
    "/training-service/trainingPlan",
    "/schedule-service/schedule",
    "/activity-service/activity/workout",
  ];

  console.log("Garmin Personal API workout capability probe");
  console.log("baseUrl:", baseUrl);
  console.log("tokenExpiresAt:", token.expiresAt.toISOString());
  console.log("---");

  const results: ProbeResult[] = [];
  for (const path of paths) {
    const result = await probeGet(baseUrl, token.accessToken, path);
    results.push(result);
    console.log(
      JSON.stringify({
        path: result.path,
        status: result.status,
        note: result.note.slice(0, 120),
      })
    );
  }

  const anyOk = results.some(
    (r) => typeof r.status === "number" && r.status >= 200 && r.status < 300
  );
  console.log("---");
  console.log(
    anyOk
      ? "RESULT: At least one workout-related GET returned 2xx (investigate further)."
      : "RESULT: No workout-related GET returned 2xx on Personal API host. Workout write remains unverified/blocked."
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
