import { describe, it, expect } from "vitest";
import { applyRoleHints } from "../src/apply-role-hints.js";
import { ConversationBlock } from "../src/types.js";

describe("transcript-parser: role hint application", () => {
  const blocks: ConversationBlock[] = [
    {
      speakerId: "speaker_1",
      role: null,
      text: "I am prescribing 500mg Amoxicillin twice daily for ten days.",
      startTime: 1000,
      endTime: 4000,
      wordCount: 10,
      fragmentCount: 1,
    },
    {
      speakerId: "speaker_2",
      role: null,
      text: "Thank you doctor, I will take it with meals as directed.",
      startTime: 4500,
      endTime: 8000,
      wordCount: 11,
      fragmentCount: 1,
    },
  ];

  it("applies a supplied speakerId -> role mapping correctly", () => {
    const roleMap = {
      speaker_1: "clinician" as const,
      speaker_2: "patient" as const,
    };

    const result = applyRoleHints(blocks, roleMap);
    expect(result[0].role).toBe("clinician");
    expect(result[1].role).toBe("patient");
  });

  it("handles case-insensitive and normalized key matching in roleMap", () => {
    const roleMap = {
      "Speaker_1": "clinician" as const,
      "SPEAKER_2": "patient" as const,
    };

    const result = applyRoleHints(blocks, roleMap);
    expect(result[0].role).toBe("clinician");
    expect(result[1].role).toBe("patient");
  });

  /**
   * REQUIRED NEGATIVE TEST per handover doc §9.1 and §12:
   * Proves that role strictly stays null on every block when no mapping is supplied,
   * even for obviously clinical-sounding text (e.g. prescribing medication, doctor references).
   * This guarantees that no heuristic or AI role inference exists in code.
   */
  it("REQUIRED: role stays null on every block when no mapping is supplied, even for obviously clinical-sounding text", () => {
    // 1. Without roleMap argument
    const withoutMap = applyRoleHints(blocks);
    expect(withoutMap[0].role).toBeNull();
    expect(withoutMap[1].role).toBeNull();

    // 2. With empty roleMap
    const withEmptyMap = applyRoleHints(blocks, {});
    expect(withEmptyMap[0].role).toBeNull();
    expect(withEmptyMap[1].role).toBeNull();

    // 3. With partial roleMap: only mapped speakers receive a role; unmapped speakers MUST stay null
    const partialMap = applyRoleHints(blocks, { speaker_1: "clinician" });
    expect(partialMap[0].role).toBe("clinician");
    expect(partialMap[1].role).toBeNull(); // Speaker 2 text contains "Thank you doctor" but role MUST stay null!
  });
});
