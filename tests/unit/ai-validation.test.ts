import { describe, expect, it } from "vitest";
import { makeContext } from "./helpers/ai-context";
import {
  extractNumericClaims,
  findUnsupportedNumericClaims,
  parseAIJson,
  scanSafety,
  validateChatResponse,
  validateWeeklyReview,
} from "@/modules/ai/validation";

function validReview(overrides: Record<string, unknown> = {}) {
  return {
    summary: "24.6 km across 4 runs in 7 days.",
    performanceAnalysis:
      "Average pace 5:30/km with Zone 2 at 48.2% of classified time.",
    trainingLoadAnalysis: "7-day STRIDE load and form -3.2 from zone summaries.",
    recoveryAnalysis: "Recovery status is ok against personal baselines.",
    strengths: ["Consistent run days"],
    improvementAreas: ["More easy aerobic volume"],
    nextWeekFocus: ["Keep volume progression gradual"],
    evidenceIds: [
      "period.current.distanceKm",
      "period.current.avgPaceSecPerKm",
      "zones.zone2Percent",
      "load.form",
      "recovery.status",
    ],
    limitations: ["Descriptive only."],
    ...overrides,
  };
}

describe("parseAIJson", () => {
  it("parses fenced JSON", () => {
    const result = parseAIJson('```json\n{"a":1}\n```');
    expect(result).toEqual({ ok: true, value: { a: 1 } });
  });

  it("parses JSON surrounded by prose", () => {
    const result = parseAIJson('Here you go: {"a":2}. Done.');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual({ a: 2 });
  });

  it("reports invalid JSON", () => {
    const result = parseAIJson("not json at all");
    expect(result.ok).toBe(false);
  });
});

describe("numeric validation", () => {
  it("extracts unit numbers and paces", () => {
    const claims = extractNumericClaims("Did 24.6 km at 5:30/km with 48.2%");
    expect(claims.map((claim) => claim.value)).toEqual([24.6, 48.2, 330]);
  });

  it("flags numbers not present in context", () => {
    const context = makeContext();
    const unsupported = findUnsupportedNumericClaims(
      "You ran 55 km this week.",
      [24.6, 17.6]
    );
    expect(unsupported).toHaveLength(1);
    expect(unsupported[0].token).toContain("55");
    expect(context.evidence.length).toBeGreaterThan(0);
  });
});

describe("validateWeeklyReview", () => {
  it("accepts a grounded response", () => {
    const result = validateWeeklyReview(
      JSON.stringify(validReview()),
      makeContext()
    );
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects unknown evidence ids", () => {
    const result = validateWeeklyReview(
      JSON.stringify(validReview({ evidenceIds: ["made.up.id"] })),
      makeContext()
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("Unknown evidence id");
  });

  it("rejects unsupported numeric claims", () => {
    const result = validateWeeklyReview(
      JSON.stringify(validReview({ summary: "55 km across 4 runs in 7 days." })),
      makeContext()
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("Unsupported numeric claim");
  });

  it("rejects medical diagnosis text", () => {
    const result = validateWeeklyReview(
      JSON.stringify(
        validReview({
          recoveryAnalysis:
            "You have asthma and should take medication for it every day.",
        })
      ),
      makeContext()
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("medical diagnosis");
  });

  it("rejects claims of plan mutation", () => {
    const result = validateWeeklyReview(
      JSON.stringify(
        validReview({
          nextWeekFocus: ["I have updated your training plan for next week."],
        })
      ),
      makeContext()
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("without approval");
  });

  it("rejects schema-invalid payloads", () => {
    const result = validateWeeklyReview(
      JSON.stringify({ summary: "short" }),
      makeContext()
    );
    expect(result.ok).toBe(false);
    expect(result.data).toBeNull();
  });
});

describe("validateChatResponse", () => {
  it("accepts a grounded answer", () => {
    const result = validateChatResponse(
      JSON.stringify({
        answer:
          "Your average pace was 5:30/km over 24.6 km with Zone 2 at 48.2%.",
        evidenceIds: [
          "period.current.avgPaceSecPerKm",
          "period.current.distanceKm",
          "zones.zone2Percent",
        ],
        limitations: ["Descriptive only."],
        uncertainty: "",
      }),
      makeContext()
    );
    expect(result.ok).toBe(true);
  });

  it("requires evidence when context has evidence", () => {
    const result = validateChatResponse(
      JSON.stringify({
        answer: "Your fitness is improving.",
        evidenceIds: [],
        limitations: [],
      }),
      makeContext()
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toContain("evidence id is required");
  });
});

describe("scanSafety", () => {
  it("allows the standard non-medical disclaimer", () => {
    expect(scanSafety("This is not a medical diagnosis.")).toEqual([]);
  });

  it("flags injury prediction", () => {
    expect(scanSafety("You predict an injury next month.").length).toBe(1);
  });
});
