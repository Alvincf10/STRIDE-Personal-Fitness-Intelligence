import { describe, expect, it } from "vitest";
import {
  assessImpulseHistory,
  MIN_DAYS_WITH_LOAD_FOR_ATL,
  MIN_DAYS_WITH_LOAD_FOR_CTL,
} from "@/modules/training-load/history";

describe("assessImpulseHistory", () => {
  it("marks ATL/CTL/form insufficient with sparse load-days", () => {
    const result = assessImpulseHistory(3);
    expect(result.acute).toBe("insufficient");
    expect(result.chronic).toBe("insufficient");
    expect(result.form).toBe("insufficient");
    expect(result.daysWithLoad).toBe(3);
  });

  it("marks acute sufficient once ATL window is met", () => {
    const result = assessImpulseHistory(MIN_DAYS_WITH_LOAD_FOR_ATL);
    expect(result.acute).toBe("sufficient");
    expect(result.chronic).toBe("insufficient");
    expect(result.form).toBe("insufficient");
  });

  it("marks form sufficient at CTL coverage", () => {
    const result = assessImpulseHistory(MIN_DAYS_WITH_LOAD_FOR_CTL);
    expect(result.acute).toBe("sufficient");
    expect(result.chronic).toBe("sufficient");
    expect(result.form).toBe("sufficient");
  });
});
