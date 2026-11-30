import { describe, expect, it } from "vitest";
import { classifyIntent } from "@/modules/ai/intent";

describe("classifyIntent", () => {
  it("classifies an Indonesian pace question as performance", () => {
    const result = classifyIntent("Kenapa pace saya minggu ini lebih lambat?");
    expect(result.intent).toBe("performance");
    expect(result.tools).toContain("get_weekly_performance");
  });

  it("classifies race readiness", () => {
    const result = classifyIntent("Apakah saya siap mengikuti half marathon?");
    expect(result.intent).toBe("race_readiness");
    expect(result.tools).toContain("get_race_prediction");
  });

  it("classifies zone 2 progress as performance", () => {
    const result = classifyIntent("Bagaimana perkembangan Zone 2 saya?");
    expect(result.intent).toBe("performance");
  });

  it("classifies next-week focus as training plan", () => {
    const result = classifyIntent("Apa fokus latihan saya minggu depan?");
    expect(result.intent).toBe("training_plan");
    expect(result.tools).toContain("get_training_plan");
  });

  it("classifies recovery questions", () => {
    const result = classifyIntent("Bagaimana recovery dan HRV saya?");
    expect(result.intent).toBe("recovery");
    expect(result.tools).toContain("get_recovery_status");
  });

  it("classifies weekly review questions", () => {
    const result = classifyIntent("Tolong review minggu ini");
    expect(result.intent).toBe("weekly_review");
  });

  it("falls back to general with no keywords", () => {
    const result = classifyIntent("halo apa kabar");
    expect(result.intent).toBe("general");
    expect(result.confidence).toBe("low");
  });

  it("prefers race readiness over generic training keywords", () => {
    const result = classifyIntent(
      "Apakah rencana latihan saya cukup untuk marathon?"
    );
    expect(result.intent).toBe("race_readiness");
  });
});
