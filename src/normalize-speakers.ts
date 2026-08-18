/**
 * Speaker label normalization for @peerbits/transcript-parser.
 * Consolidates inconsistent raw speaker labels across ASR engines into stable internal IDs.
 * Pure label normalization — zero role or content inference.
 */

import { RawUtterance } from "./types.js";

/**
 * Standardizes a raw speaker label into a clean canonical speaker identifier.
 * Examples:
 * - "Speaker 1" -> "speaker_1"
 * - "SPEAKER_01" -> "speaker_1"
 * - "spk_0" -> "speaker_0"
 * - "Doctor Smith" -> "doctor_smith"
 * - "Dr. Jane Doe" -> "dr_jane_doe"
 */
export function canonicalizeSpeakerLabel(raw: string, indexMap?: Map<string, string>): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "speaker_unknown";
  }

  // If already mapped in this session/pass, return cached canonical ID
  if (indexMap && indexMap.has(trimmed)) {
    return indexMap.get(trimmed)!;
  }

  // Check for common ASR patterns with numeric indices:
  // "Speaker 1", "speaker_1", "SPEAKER 01", "spk_1", "spk1", "Speaker#1", "S1", "Speaker A"
  const numMatch = trimmed.match(/^(?:speaker|spk|s)[\s_\-#]*(\d+)$/i);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    const id = `speaker_${num}`;
    if (indexMap) indexMap.set(trimmed, id);
    return id;
  }

  const alphaMatch = trimmed.match(/^(?:speaker|spk)[\s_\-#]*([a-z])$/i);
  if (alphaMatch) {
    const letter = alphaMatch[1].toLowerCase();
    const id = `speaker_${letter}`;
    if (indexMap) indexMap.set(trimmed, id);
    return id;
  }

  // Slugify arbitrary names cleanly (e.g. "Doctor Smith" -> "doctor_smith")
  const slug = trimmed
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const finalId = slug || "speaker_unknown";
  if (indexMap) indexMap.set(trimmed, finalId);
  return finalId;
}

/**
 * Normalizes speaker labels across an array of raw utterances into consistent speaker IDs.
 */
export function normalizeSpeakers(utterances: RawUtterance[]): RawUtterance[] {
  const labelMap = new Map<string, string>();

  return utterances.map((u) => ({
    ...u,
    speaker: canonicalizeSpeakerLabel(u.speaker, labelMap),
  }));
}
