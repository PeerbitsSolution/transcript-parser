import { describe, it, expect } from "vitest";
import { computeMetadata } from "../src/metadata.js";
import { ConversationBlock } from "../src/types.js";

describe("transcript-parser: metadata computation", () => {
  const sampleBlocks: ConversationBlock[] = [
    {
      speakerId: "speaker_1",
      role: "clinician",
      text: "Good morning. How are you feeling today?",
      startTime: 1000,
      endTime: 4000, // 3000ms speaking time
      wordCount: 7,
      fragmentCount: 2,
    },
    {
      speakerId: "speaker_2",
      role: "patient",
      text: "Good morning doctor. I have been having occasional coughs.",
      startTime: 5000,
      endTime: 10000, // 5000ms speaking time
      wordCount: 9,
      fragmentCount: 2,
    },
    {
      speakerId: "speaker_1",
      role: "clinician",
      text: "Let me check your throat and lungs.",
      startTime: 11000,
      endTime: 13000, // 2000ms speaking time
      wordCount: 7,
      fragmentCount: 1,
    },
  ];

  it("computes duration, turn/word counts, and speaker-change count against a known fixture", () => {
    const metadata = computeMetadata(sampleBlocks);

    // Total duration: 13000ms - 1000ms = 12000ms
    expect(metadata.totalDurationMs).toBe(12000);
    expect(metadata.totalDurationFormatted).toBe("00:00:12.000");

    // Turn count: 3 blocks
    expect(metadata.turnCount).toBe(3);

    // Total word count: 7 + 9 + 7 = 23
    expect(metadata.totalWordCount).toBe(23);

    // Distinct speakers: 2 (speaker_1 and speaker_2)
    expect(metadata.speakerCount).toBe(2);

    // Speaker changes: 2 (speaker_1 -> speaker_2, speaker_2 -> speaker_1)
    expect(metadata.speakerChangeCount).toBe(2);

    // Per-speaker stats
    const s1 = metadata.speakerStats["speaker_1"];
    expect(s1).toBeDefined();
    expect(s1.turnCount).toBe(2);
    expect(s1.wordCount).toBe(14);
    expect(s1.totalSpeakingTimeMs).toBe(5000); // 3000 + 2000

    const s2 = metadata.speakerStats["speaker_2"];
    expect(s2).toBeDefined();
    expect(s2.turnCount).toBe(1);
    expect(s2.wordCount).toBe(9);
    expect(s2.totalSpeakingTimeMs).toBe(5000);

    // Total speaking time = 10000ms, each speaker had 50%
    expect(s1.speakingTimePercentage).toBe(50);
    expect(s2.speakingTimePercentage).toBe(50);
  });

  it("handles empty blocks gracefully", () => {
    const emptyMeta = computeMetadata([]);
    expect(emptyMeta.totalDurationMs).toBe(0);
    expect(emptyMeta.turnCount).toBe(0);
    expect(emptyMeta.totalWordCount).toBe(0);
    expect(emptyMeta.speakerCount).toBe(0);
    expect(emptyMeta.speakerChangeCount).toBe(0);
    expect(emptyMeta.speakerStats).toEqual({});
  });
});
