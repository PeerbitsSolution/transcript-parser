/**
 * SubRip (SRT) format adapter for @peerbits/transcript-parser.
 * Grounded in the standard SubRip subtitle format specification.
 * Parses already-diarized SRT transcripts into RawUtterance[].
 */

import { RawUtterance } from "../types.js";
import { extractSpeakerAndText } from "./webvtt.js";

/**
 * Parses SRT timestamp string (HH:MM:SS,mmm or HH:MM:SS.mmm) into milliseconds.
 */
export function parseSrtTimestamp(timestamp: string): number {
  const clean = timestamp.trim();
  const parts = clean.split(":");
  if (parts.length !== 3) {
    throw new Error(`Invalid SRT timestamp format: "${timestamp}"`);
  }

  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  const secondsParts = parts[2].split(/[\.,]/);
  const seconds = parseInt(secondsParts[0], 10);
  const millis = parseInt((secondsParts[1] || "0").padEnd(3, "0").slice(0, 3), 10);

  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds) || isNaN(millis)) {
    throw new Error(`Invalid SRT timestamp format: "${timestamp}"`);
  }

  return (hours * 3600 + minutes * 60 + seconds) * 1000 + millis;
}

/**
 * Parses an SRT transcript string into RawUtterance[].
 */
export function parseSRT(content: string): RawUtterance[] {
  if (!content || typeof content !== "string") {
    throw new Error("SRT input must be a non-empty string");
  }

  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const blocks = normalized.split(/\n\s*\n/);
  const utterances: RawUtterance[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
    if (lines.length < 2) continue;

    let indexLine = "";
    let timingLine = "";
    let textStartIndex = 0;

    if (lines[0].includes("-->")) {
      timingLine = lines[0];
      textStartIndex = 1;
    } else if (lines.length >= 2 && lines[1].includes("-->")) {
      indexLine = lines[0];
      timingLine = lines[1];
      textStartIndex = 2;
    } else {
      continue;
    }

    const [startStr, endStr] = timingLine.split("-->").map((s) => s.trim());
    if (!startStr || !endStr) continue;

    const startTime = parseSrtTimestamp(startStr);
    const endTime = parseSrtTimestamp(endStr);

    if (endTime < startTime) {
      throw new Error(`Invalid SRT cue: endTime (${endTime}ms) is earlier than startTime (${startTime}ms)`);
    }

    const rawBlockText = lines.slice(textStartIndex).join(" ");
    const { speaker, text } = extractSpeakerAndText(rawBlockText);

    if (text) {
      utterances.push({
        id: indexLine || undefined,
        speaker,
        text,
        startTime,
        endTime,
      });
    }
  }

  return utterances;
}
