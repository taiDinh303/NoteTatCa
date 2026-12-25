import { describe, expect, it } from "vitest";
import { answerQuestion, welcome } from "./helpAnswers";

describe("helpAnswers", () => {
  it("returns a welcome message for empty input", () => {
    expect(answerQuestion("   ", "en").kind).toBe("welcome");
  });

  it("matches the multi-label rule", () => {
    const answer = answerQuestion("how do I add a label to multiple notes", "en");
    expect(answer.kind).toBe("rule");
    expect(answer.ruleId).toBe("add-label-to-multiple-notes");
    expect(answer.text.length).toBeGreaterThan(20);
  });

  it("matches the Vietnamese reminder rule", () => {
    const answer = answerQuestion("đặt reminder cho note", "vi");
    expect(answer.ruleId).toBe("set-reminder");
  });

  it("returns a help fallback for unknown questions", () => {
    const answer = answerQuestion("blorp blorp blorp", "en");
    expect(answer.kind).toBe("fallback");
    expect(answer.link?.to).toBe("/help");
  });

  it("localizes the welcome message", () => {
    expect(welcome("vi")).toContain("NoteTatCa");
    expect(welcome("ja")).toContain("NoteTatCa");
  });
});
