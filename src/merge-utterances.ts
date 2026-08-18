/**
 * Utterance merging for @peerbits/transcript-parser.
 * Combines consecutive same-speaker fragments within a configurable time-gap threshold.
 * Purely deterministic, timestamp-based rule only — zero content re-segmentation.
 */

import { RawUtterance, ConversationBlock } from "./types.js";

/**
 * Formats millisecond duration/timestamp into HH:MM:SS.mmm string.
 */
export function formatMilliseconds(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const millis = Math.floor(ms % 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  const mmm = String(millis).padStart(3, "0");

  return `${hh}:${mm}:${ss}.${mmm}`;
}

/**
 * Counts words in a string cleanly.
 */
export function countWords(text: string): number {
  const words = text.trim().split(/\s+/);
  return words.length === 1 && words[0] === "" ? 0 : words.length;
}

/**
 * Merges consecutive same-speaker utterances if the time gap between them
 * (next.startTime - current.endTime) is <= gapThresholdMs.
 *
 * @param utterances List of raw or normalized utterances
 * @param gapThresholdMs Maximum gap in milliseconds to merge across (default: 2000ms)
 * @returns Array of structured ConversationBlock objects
 */
export function mergeUtterances(
  utterances: RawUtterance[],
  gapThresholdMs: number = 2000
): ConversationBlock[] {
  if (!utterances || utterances.length === 0) {
    return [];
  }

  const blocks: ConversationBlock[] = [];

  let currentSpeaker = utterances[0].speaker;
  let currentTextParts = [utterances[0].text];
  let currentStartTime = utterances[0].startTime;
  let currentEndTime = utterances[0].endTime;
  let currentFragmentCount = 1;

  for (let i = 1; i < utterances.length; i++) {
    const next = utterances[i];
    const isSameSpeaker = next.speaker === currentSpeaker;
    const timeGap = next.startTime - currentEndTime;
    const isWithinThreshold = timeGap <= gapThresholdMs && timeGap >= -500; // allow small overlaps

    if (isSameSpeaker && isWithinThreshold) {
      // Merge into active block
      currentTextParts.push(next.text);
      currentEndTime = Math.max(currentEndTime, next.endTime);
      currentFragmentCount++;
    } else {
      // Flush active block
      const fullText = currentTextParts.join(" ").replace(/\s+/g, " ").trim();
      blocks.push({
        speakerId: currentSpeaker,
        role: null,
        text: fullText,
        startTime: currentStartTime,
        endTime: currentEndTime,
        startTimeFormatted: formatMilliseconds(currentStartTime),
        endTimeFormatted: formatMilliseconds(currentEndTime),
        wordCount: countWords(fullText),
        fragmentCount: currentFragmentCount,
      });

      // Start new block
      currentSpeaker = next.speaker;
      currentTextParts = [next.text];
      currentStartTime = next.startTime;
      currentEndTime = next.endTime;
      currentFragmentCount = 1;
    }
  }

  // Flush final block
  const fullText = currentTextParts.join(" ").replace(/\s+/g, " ").trim();
  blocks.push({
    speakerId: currentSpeaker,
    role: null,
    text: fullText,
    startTime: currentStartTime,
    endTime: currentEndTime,
    startTimeFormatted: formatMilliseconds(currentStartTime),
    endTimeFormatted: formatMilliseconds(currentEndTime),
    wordCount: countWords(fullText),
    fragmentCount: currentFragmentCount,
  });

  return blocks;
}
