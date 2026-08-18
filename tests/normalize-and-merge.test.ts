import { describe, it, expect } from "vitest";
import { normalizeSpeakers, canonicalizeSpeakerLabel } from "../src/normalize-speakers.js";
import { mergeUtterances, formatMilliseconds, countWords } from "../src/merge-utterances.js";
import { RawUtterance } from "../src/types.js";

describe("transcript-parser: speaker normalization", () => {
  it("consolidates varied raw speaker label conventions", () => {
    expect(canonicalizeSpeakerLabel("Speaker 1")).toBe("speaker_1");
    expect(canonicalizeSpeakerLabel("SPEAKER_01")).toBe("speaker_1");
    expect(canonicalizeSpeakerLabel("spk_2")).toBe("speaker_2");
    expect(canonicalizeSpeakerLabel("SPK 03")).toBe("speaker_3");
    expect(canonicalizeSpeakerLabel("Speaker A")).toBe("speaker_a");
    expect(canonicalizeSpeakerLabel("Doctor Smith")).toBe("doctor_smith");
    expect(canonicalizeSpeakerLabel("Dr. Jane Doe")).toBe("dr_jane_doe");
    expect(canonicalizeSpeakerLabel("")).toBe("speaker_unknown");
  });

  it("normalizeSpeakers normalizes all utterances in an array consistently", () => {
    const utterances: RawUtterance[] = [
      { speaker: "Speaker 1", text: "Hello", startTime: 0, endTime: 1000 },
      { speaker: "SPEAKER_01", text: "there", startTime: 1200, endTime: 2000 },
      { speaker: "spk_2", text: "Hi doctor", startTime: 2500, endTime: 3500 },
    ];

    const normalized = normalizeSpeakers(utterances);
    expect(normalized[0].speaker).toBe("speaker_1");
    expect(normalized[1].speaker).toBe("speaker_1");
    expect(normalized[2].speaker).toBe("speaker_2");
  });
});

describe("transcript-parser: utterance merging", () => {
  it("merges consecutive same-speaker fragments within the time-gap threshold", () => {
    const utterances: RawUtterance[] = [
      { speaker: "speaker_1", text: "Good morning.", startTime: 1000, endTime: 2000 },
      { speaker: "speaker_1", text: "How are you feeling?", startTime: 2500, endTime: 4000 }, // gap: 500ms <= 2000ms
    ];

    const merged = mergeUtterances(utterances, 2000);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      speakerId: "speaker_1",
      role: null,
      text: "Good morning. How are you feeling?",
      startTime: 1000,
      endTime: 4000,
      wordCount: 6,
      fragmentCount: 2,
    });
  });

  it("does NOT merge across a speaker change", () => {
    const utterances: RawUtterance[] = [
      { speaker: "speaker_1", text: "Hello.", startTime: 1000, endTime: 2000 },
      { speaker: "speaker_2", text: "Hi there.", startTime: 2100, endTime: 3000 },
    ];

    const merged = mergeUtterances(utterances, 2000);
    expect(merged).toHaveLength(2);
    expect(merged[0].speakerId).toBe("speaker_1");
    expect(merged[1].speakerId).toBe("speaker_2");
  });

  it("does NOT merge when time gap exceeds configured threshold", () => {
    const utterances: RawUtterance[] = [
      { speaker: "speaker_1", text: "Let me check the chart.", startTime: 1000, endTime: 2000 },
      { speaker: "speaker_1", text: "Okay, everything looks in order.", startTime: 6000, endTime: 8000 }, // gap: 4000ms > 2000ms
    ];

    const merged = mergeUtterances(utterances, 2000);
    expect(merged).toHaveLength(2);
    expect(merged[0].text).toBe("Let me check the chart.");
    expect(merged[1].text).toBe("Okay, everything looks in order.");
  });

  it("helper utilities: formatMilliseconds and countWords", () => {
    expect(formatMilliseconds(0)).toBe("00:00:00.000");
    expect(formatMilliseconds(65432)).toBe("00:01:05.432");
    expect(formatMilliseconds(3661005)).toBe("01:01:01.005");

    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
    expect(countWords("one two three")).toBe(3);
  });
});
