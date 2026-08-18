/**
 * Conversation metadata computation for @peerbits/transcript-parser.
 * Purely computed mechanical statistics: duration, turn counts, word counts,
 * speaker changes, speaking times. Zero content interpretation of any kind.
 */

import { ConversationBlock, ConversationMetadata, SpeakerStats } from "./types.js";
import { formatMilliseconds } from "./merge-utterances.js";

/**
 * Computes conversation-level metadata and per-speaker metrics over ConversationBlock[].
 */
export function computeMetadata(blocks: ConversationBlock[]): ConversationMetadata {
  if (!blocks || blocks.length === 0) {
    return {
      totalDurationMs: 0,
      totalDurationFormatted: "00:00:00.000",
      turnCount: 0,
      totalWordCount: 0,
      speakerCount: 0,
      speakerChangeCount: 0,
      speakerStats: {},
    };
  }

  let earliestStart = blocks[0].startTime;
  let latestEnd = blocks[0].endTime;
  let totalWordCount = 0;
  let speakerChanges = 0;

  const speakerStatsMap: Record<
    string,
    {
      speakerId: string;
      role: ConversationBlock["role"];
      turnCount: number;
      wordCount: number;
      totalSpeakingTimeMs: number;
    }
  > = {};

  let prevSpeaker = blocks[0].speakerId;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.startTime < earliestStart) earliestStart = b.startTime;
    if (b.endTime > latestEnd) latestEnd = b.endTime;

    totalWordCount += b.wordCount;

    if (i > 0 && b.speakerId !== prevSpeaker) {
      speakerChanges++;
      prevSpeaker = b.speakerId;
    }

    if (!speakerStatsMap[b.speakerId]) {
      speakerStatsMap[b.speakerId] = {
        speakerId: b.speakerId,
        role: b.role,
        turnCount: 0,
        wordCount: 0,
        totalSpeakingTimeMs: 0,
      };
    }

    const stats = speakerStatsMap[b.speakerId];
    stats.turnCount++;
    stats.wordCount += b.wordCount;
    stats.totalSpeakingTimeMs += Math.max(0, b.endTime - b.startTime);
    if (b.role && !stats.role) {
      stats.role = b.role;
    }
  }

  const totalDurationMs = Math.max(0, latestEnd - earliestStart);
  const totalSpeakingTimeAcrossSpeakers = Object.values(speakerStatsMap).reduce(
    (acc, s) => acc + s.totalSpeakingTimeMs,
    0
  );

  const finalSpeakerStats: Record<string, SpeakerStats> = {};
  for (const [id, s] of Object.entries(speakerStatsMap)) {
    const pct =
      totalSpeakingTimeAcrossSpeakers > 0
        ? Math.round((s.totalSpeakingTimeMs / totalSpeakingTimeAcrossSpeakers) * 1000) / 10
        : 0;

    finalSpeakerStats[id] = {
      ...s,
      speakingTimePercentage: pct,
    };
  }

  return {
    totalDurationMs,
    totalDurationFormatted: formatMilliseconds(totalDurationMs),
    turnCount: blocks.length,
    totalWordCount,
    speakerCount: Object.keys(finalSpeakerStats).length,
    speakerChangeCount: speakerChanges,
    speakerStats: finalSpeakerStats,
  };
}
