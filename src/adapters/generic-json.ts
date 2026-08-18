/**
 * Generic JSON format adapter for @peerbits/transcript-parser.
 * Parses arbitrary JSON transcript arrays into RawUtterance[].
 */

import { RawUtterance } from "../types.js";
import { parseVttTimestamp } from "./webvtt.js";

/**
 * Parses timestamp value which could be milliseconds (number), seconds (number),
 * or timestamp string ("00:01:23.456", "01:23.456", ISO string).
 */
export function normalizeTimeValue(value: unknown): number {
  if (typeof value === "number") {
    if (isNaN(value) || value < 0) {
      throw new Error(`Invalid numeric timestamp: ${value}`);
    }
    // If value is small float (e.g. 1.25 representing seconds), check if it might be seconds
    // Usually, timestamps under 1000 in raw audio transcript JSON are either seconds or ms.
    // If given with decimals (e.g. 12.5), treat as seconds if specified, but if integer ms, treat as ms.
    return value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      return parseFloat(trimmed);
    }
    return parseVttTimestamp(trimmed);
  }

  throw new Error(`Invalid timestamp value: ${JSON.stringify(value)}`);
}

/**
 * Parses a generic JSON array or JSON string into RawUtterance[].
 */
export function parseGenericJson(input: unknown): RawUtterance[] {
  let data: unknown = input;

  if (typeof input === "string") {
    try {
      data = JSON.parse(input);
    } catch (err) {
      throw new Error(`Failed to parse generic JSON input: ${(err as Error).message}`);
    }
  }

  if (!Array.isArray(data)) {
    // If wrapped in an object like { utterances: [...] } or { transcript: [...] }
    if (data && typeof data === "object") {
      const obj = data as Record<string, unknown>;
      if (Array.isArray(obj.utterances)) {
        data = obj.utterances;
      } else if (Array.isArray(obj.transcript)) {
        data = obj.transcript;
      } else if (Array.isArray(obj.segments)) {
        data = obj.segments;
      } else if (Array.isArray(obj.cues)) {
        data = obj.cues;
      } else {
        throw new Error("Generic JSON input must be an array of utterance objects or contain an utterances/segments array");
      }
    } else {
      throw new Error("Generic JSON input must be an array of utterance objects");
    }
  }

  const utterances: RawUtterance[] = [];

  for (let idx = 0; idx < (data as unknown[]).length; idx++) {
    const item = (data as unknown[])[idx];
    if (!item || typeof item !== "object") {
      continue;
    }

    const rec = item as Record<string, unknown>;
    const speaker = String(rec.speaker || rec.speakerId || rec.speaker_id || rec.speakerLabel || "Unknown").trim();
    const text = String(rec.text || rec.content || rec.transcript || rec.value || "").trim();

    if (!text) {
      continue;
    }

    let start = 0;
    let end = 0;

    const rawStart = rec.startTime ?? rec.start_time ?? rec.start ?? rec.startTimeMs;
    const rawEnd = rec.endTime ?? rec.end_time ?? rec.end ?? rec.endTimeMs;

    if (rawStart !== undefined) {
      start = normalizeTimeValue(rawStart);
    }
    if (rawEnd !== undefined) {
      end = normalizeTimeValue(rawEnd);
    }

    // Convert seconds to milliseconds if start & end are in fractional seconds format (e.g. start: 1.2, end: 3.4)
    // Heuristic: if max time < 1000 and has floating points, or specifically tagged
    if (typeof rawStart === "number" && typeof rawEnd === "number") {
      if (rec.startTimeMs === undefined && rec.endTimeMs === undefined && (rawStart < 300 && rawEnd < 300) && (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd))) {
        start = Math.round(rawStart * 1000);
        end = Math.round(rawEnd * 1000);
      }
    }

    if (end < start) {
      throw new Error(`Invalid JSON utterance at index ${idx}: endTime (${end}) is earlier than startTime (${start})`);
    }

    utterances.push({
      id: rec.id !== undefined ? String(rec.id) : undefined,
      speaker: speaker || "Unknown",
      text,
      startTime: start,
      endTime: end,
    });
  }

  return utterances;
}
