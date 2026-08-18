import { describe, it, expect } from "vitest";
import {
  parseTranscript,
  parseWebVTT,
  parseSRT,
  parseGenericJson,
  normalizeSpeakers,
  canonicalizeSpeakerLabel,
  mergeUtterances,
  applyRoleHints,
  computeMetadata,
  validateUtterances,
  validateConversationBlocks,
} from "../src/index.js";

describe("transcript-parser: adversarial edge cases & stress tests", () => {
  describe("1. Poisoned, Corrupt & Primitive Inputs", () => {
    it("safely handles non-string and empty inputs to parsers", () => {
      expect(() => parseWebVTT("")).toThrow(/non-empty string/);
      expect(() => parseWebVTT(null as any)).toThrow(/non-empty string/);
      expect(() => parseWebVTT(undefined as any)).toThrow(/non-empty string/);
      expect(() => parseWebVTT("   \n\n   ")).toThrow(/Missing 'WEBVTT'/);

      expect(() => parseSRT("")).toThrow(/non-empty string/);
      expect(() => parseSRT(null as any)).toThrow(/non-empty string/);
      expect(() => parseSRT(123 as any)).toThrow(/non-empty string/);

      expect(() => parseGenericJson("not-json")).toThrow(/Failed to parse generic JSON/);
      expect(() => parseGenericJson("")).toThrow(/Failed to parse generic JSON/);
      expect(() => parseGenericJson(123 as any)).toThrow(/must be an array/);
      expect(() => parseGenericJson(null as any)).toThrow(/must be an array/);
    });

    it("survives prototype pollution and constructor overrides in JSON input", () => {
      const poisonedJson = `[
        {"speaker": "Speaker 1", "text": "Normal text", "startTime": 1000, "endTime": 2000, "__proto__": {"polluted": true}},
        {"speaker": "Speaker 2", "text": "Second turn", "startTime": 2500, "endTime": 4000, "constructor": {"prototype": {"admin": true}}}
      ]`;

      const res = parseTranscript(poisonedJson);
      expect(res.blocks).toHaveLength(2);
      expect((Object.prototype as any).polluted).toBeUndefined();
    });
  });

  describe("2. WebVTT Advanced & Malformed Syntax Edge Cases", () => {
    it("handles WebVTT with BOM (Byte Order Mark), NOTE blocks, and rich nested tags", () => {
      const vttWithBom = `\uFEFFWEBVTT - Header Information
NOTE This is a top comment block
NOTE Another note line

cue-header-001
00:00:01.050 --> 00:00:03.400 align:start position:20% line:0
<v.loud.doctor Dr. O'Connor-Smith, MD>Hello! <b>Please</b> take a <i>seat</i>.</v>

NOTE inline comment

00:00:04.000 --> 00:00:06.000
[Patient]: Thank you, <c.highlight>doctor</c>.`;

      const utterances = parseWebVTT(vttWithBom);
      expect(utterances).toHaveLength(2);
      expect(utterances[0].speaker).toBe("Dr. O'Connor-Smith, MD");
      expect(utterances[0].text).toBe("Hello! Please take a seat.");
      expect(utterances[0].startTime).toBe(1050);
      expect(utterances[0].endTime).toBe(3400);

      expect(utterances[1].speaker).toBe("Patient");
      expect(utterances[1].text).toBe("Thank you, doctor.");
    });

    it("handles short timestamp formats (MM:SS.mmm) and varied decimal precisions", () => {
      const shortTimestamps = `WEBVTT

01:05.1 --> 01:10.55
Speaker 1: Checking short timestamps.

02:15.000 --> 02:20.999
Speaker 2: Timestamp response.`;

      const utterances = parseWebVTT(shortTimestamps);
      expect(utterances[0].startTime).toBe(65100);
      expect(utterances[0].endTime).toBe(70550);
      expect(utterances[1].startTime).toBe(135000);
      expect(utterances[1].endTime).toBe(140999);
    });

    it("rejects WebVTT cues with end time earlier than start time", () => {
      const corruptTiming = `WEBVTT

00:05:00.000 --> 00:02:00.000
Speaker 1: Time travel paradox.`;

      expect(() => parseWebVTT(corruptTiming)).toThrow(/earlier than startTime/);
    });
  });

  describe("3. SRT Advanced & Malformed Syntax Edge Cases", () => {
    it("handles multi-line text cues, missing cue index, and colon/bracket speaker variations", () => {
      const messySrt = `1
00:00:01,000 --> 00:00:04,500
Dr. Jane Watson:
This is line one of dialogue.
And this is line two with medication instructions.

00:00:05,200 --> 00:00:08,000
[Patient 42]: I understand clearly.
I will follow instructions.`;

      const utterances = parseSRT(messySrt);
      expect(utterances).toHaveLength(2);
      expect(utterances[0].speaker).toBe("Dr. Jane Watson");
      expect(utterances[0].text).toBe("This is line one of dialogue. And this is line two with medication instructions.");
      expect(utterances[1].speaker).toBe("Patient 42");
    });
  });

  describe("4. Speaker Normalization Stress Tests", () => {
    it("handles exotic and noisy speaker labels without crashing or losing identity", () => {
      expect(canonicalizeSpeakerLabel("SPEAKER_001")).toBe("speaker_1");
      expect(canonicalizeSpeakerLabel("spk-05")).toBe("speaker_5");
      expect(canonicalizeSpeakerLabel("S_12")).toBe("speaker_12");
      expect(canonicalizeSpeakerLabel("Speaker B")).toBe("speaker_b");
      expect(canonicalizeSpeakerLabel("   SPK 99   ")).toBe("speaker_99");
      expect(canonicalizeSpeakerLabel("Dr. Sarah O'Connor, MD")).toBe("dr_sarah_oconnor_md");
      expect(canonicalizeSpeakerLabel("Nurse-Practitioner_Kelly")).toBe("nurse_practitioner_kelly");
      expect(canonicalizeSpeakerLabel("   ")).toBe("speaker_unknown");
      expect(canonicalizeSpeakerLabel("___")).toBe("speaker_unknown");
    });
  });

  describe("5. Utterance Merging Exact Boundary Conditions", () => {
    it("merges exact boundary time gaps (gap === gapThresholdMs)", () => {
      const utterances = [
        { speaker: "speaker_1", text: "Part one.", startTime: 1000, endTime: 2000 },
        { speaker: "speaker_1", text: "Part two.", startTime: 4000, endTime: 5000 }, // gap exactly 2000ms
      ];

      const merged = mergeUtterances(utterances, 2000);
      expect(merged).toHaveLength(1);
      expect(merged[0].text).toBe("Part one. Part two.");
      expect(merged[0].fragmentCount).toBe(2);
    });

    it("splits when time gap is 1ms above threshold (gap === gapThresholdMs + 1)", () => {
      const utterances = [
        { speaker: "speaker_1", text: "Part one.", startTime: 1000, endTime: 2000 },
        { speaker: "speaker_1", text: "Part two.", startTime: 4001, endTime: 5000 }, // gap 2001ms > 2000ms
      ];

      const merged = mergeUtterances(utterances, 2000);
      expect(merged).toHaveLength(2);
    });

    it("handles zero-gap / back-to-back same-speaker utterances", () => {
      const utterances = [
        { speaker: "speaker_1", text: "First thought.", startTime: 1000, endTime: 2000 },
        { speaker: "speaker_1", text: "Immediate next thought.", startTime: 2000, endTime: 3000 }, // gap 0ms
      ];

      const merged = mergeUtterances(utterances, 2000);
      expect(merged).toHaveLength(1);
      expect(merged[0].endTime).toBe(3000);
    });

    it("handles slight audio overlap (-200ms) by same speaker", () => {
      const utterances = [
        { speaker: "speaker_1", text: "Fragment one.", startTime: 1000, endTime: 2500 },
        { speaker: "speaker_1", text: "Fragment two.", startTime: 2300, endTime: 3500 }, // -200ms overlap
      ];

      const merged = mergeUtterances(utterances, 2000);
      expect(merged).toHaveLength(1);
      expect(merged[0].endTime).toBe(3500);
    });
  });

  describe("6. Role Hints Absolute Deterministic Guardrails", () => {
    it("guarantees unmapped speakers NEVER get inferred roles under any text scenario", () => {
      const heavilyClinicalBlocks = [
        {
          speakerId: "speaker_1",
          role: null,
          text: "I am Dr. Adams. I am diagnosing you with Stage 2 Hypertension and prescribing Lisinopril 20mg.",
          startTime: 0,
          endTime: 5000,
          wordCount: 15,
          fragmentCount: 1,
        },
        {
          speakerId: "speaker_2",
          role: null,
          text: "Thank you doctor, my symptoms started last week and I felt chest pressure.",
          startTime: 5500,
          endTime: 10000,
          wordCount: 12,
          fragmentCount: 1,
        },
      ];

      // Test 1: No role map
      const res1 = applyRoleHints(heavilyClinicalBlocks);
      expect(res1[0].role).toBeNull();
      expect(res1[1].role).toBeNull();

      // Test 2: Role map only maps speaker_2 to caregiver (override test)
      const res2 = applyRoleHints(heavilyClinicalBlocks, { speaker_2: "caregiver" });
      expect(res2[0].role).toBeNull(); // Speaker 1 text says "I am Dr. Adams" but role MUST stay null!
      expect(res2[1].role).toBe("caregiver");
    });
  });

  describe("7. Metadata Calculation Extremes", () => {
    it("handles single-turn, 0ms duration, and massive turn count transcripts gracefully", () => {
      // 0ms duration utterance
      const instantBlock = [
        {
          speakerId: "speaker_1",
          role: null,
          text: "Uh-huh.",
          startTime: 1000,
          endTime: 1000,
          wordCount: 1,
          fragmentCount: 1,
        },
      ];

      const meta = computeMetadata(instantBlock);
      expect(meta.totalDurationMs).toBe(0);
      expect(meta.speakerStats["speaker_1"].speakingTimePercentage).toBe(0);
      expect(isNaN(meta.speakerStats["speaker_1"].speakingTimePercentage)).toBe(false);
    });

    it("stress tests metadata computation with 5,000 rapid turns", () => {
      const blocks = [];
      for (let i = 0; i < 5000; i++) {
        const spk = i % 2 === 0 ? "speaker_1" : "speaker_2";
        blocks.push({
          speakerId: spk,
          role: null,
          text: `Turn number ${i} in large benchmark test`,
          startTime: i * 1000,
          endTime: i * 1000 + 800,
          wordCount: 7,
          fragmentCount: 1,
        });
      }

      const meta = computeMetadata(blocks);
      expect(meta.turnCount).toBe(5000);
      expect(meta.totalWordCount).toBe(35000);
      expect(meta.speakerChangeCount).toBe(4999);
      expect(meta.speakerCount).toBe(2);
      expect(meta.totalDurationMs).toBe(5000 * 1000 - 200);
    });
  });

  describe("8. Validation Helpers Stress Tests", () => {
    it("flags bad utterance data structures", () => {
      expect(validateUtterances(null as any).valid).toBe(false);
      expect(validateUtterances([]).valid).toBe(false);
      expect(validateUtterances([{ speaker: "", text: "test", startTime: 0, endTime: 100 }]).valid).toBe(false);
      expect(validateUtterances([{ speaker: "s1", text: "", startTime: 0, endTime: 100 }]).valid).toBe(false);
      expect(validateUtterances([{ speaker: "s1", text: "test", startTime: 100, endTime: 50 }]).valid).toBe(false);
      expect(validateUtterances([{ speaker: "s1", text: "test", startTime: -5, endTime: 50 }]).valid).toBe(false);

      expect(validateConversationBlocks(null as any).valid).toBe(false);
      expect(validateConversationBlocks([{ speakerId: "", role: null, text: "t", startTime: 0, endTime: 10, wordCount: 1, fragmentCount: 1 }]).valid).toBe(false);
    });
  });
});
