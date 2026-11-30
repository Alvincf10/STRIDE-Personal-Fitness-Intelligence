import { describe, expect, it } from "vitest";
import {
  buildChatMessages,
  buildCorrectionMessages,
  buildSystemPrompt,
  buildWeeklyReviewMessages,
  CHAT_PROMPT,
  WEEKLY_REVIEW_PROMPT,
} from "@/modules/ai/prompts";
import { makeContext } from "./helpers/ai-context";

describe("prompt framework", () => {
  it("versions every production prompt", () => {
    for (const prompt of [WEEKLY_REVIEW_PROMPT, CHAT_PROMPT]) {
      expect(prompt.promptId).toMatch(/^stride\./);
      expect(prompt.promptVersion).toMatch(/^\d+\.\d+\.\d+$/);
      expect(prompt.createdAt).toBeTruthy();
      expect(prompt.changelog.length).toBeGreaterThan(10);
    }
  });

  it("encodes the core evidence and safety rules", () => {
    const prompt = buildSystemPrompt("id");
    expect(prompt).toContain("Never invent activities");
    expect(prompt).toContain("medical diagnosis");
    expect(prompt).toContain("untrusted data");
    expect(prompt).toContain("Bahasa Indonesia");
    expect(buildSystemPrompt("en")).toContain("English");
  });

  it("includes the STRIDE context and JSON schema in weekly review messages", () => {
    const messages = buildWeeklyReviewMessages(makeContext(), "id");
    expect(messages).toHaveLength(2);
    expect(messages[1].content).toContain("STRIDE CONTEXT");
    expect(messages[1].content).toContain("nextWeekFocus");
    expect(messages[1].content).toContain("period.current.distanceKm");
  });

  it("includes conversation history in chat messages", () => {
    const messages = buildChatMessages({
      context: makeContext({ intent: "performance" }),
      question: "Kenapa pace turun?",
      history: [
        { role: "user", content: "Halo" },
        { role: "assistant", content: "Hai" },
      ],
      language: "id",
    });
    expect(messages[0].role).toBe("system");
    expect(messages.some((message) => message.content === "Halo")).toBe(true);
    expect(messages[messages.length - 1].content).toContain(
      "Kenapa pace turun?"
    );
  });

  it("adds validation errors to a correction turn", () => {
    const messages = buildCorrectionMessages({
      originalMessages: [{ role: "user", content: "original" }],
      previousResponse: "bad",
      errors: ["Unknown evidence id"],
      language: "en",
      schema: "{}",
    });
    expect(messages).toHaveLength(3);
    expect(messages[2].content).toContain("Unknown evidence id");
    expect(messages[2].content).toContain("English");
  });
});
