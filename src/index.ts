/**
 * transcript-parser — Deterministic post-diarization transcript structuring.
 * NOT speaker diarization from audio, NOT AI/LLM role inference or summarization.
 * Grounded in open format specifications and rule-based conversation structuring.
 */

export const VERSION = "1.0.0";

// Core Types
export type {
  RawUtterance,
  ConversationBlock,
  ConversationMetadata,
  SpeakerStats,
  SpeakerRole,
  SpeakerRoleMap,
  TranscriptParserOptions,
  ParsedTranscript,
  TranscriptFormatAdapter,
} from "./types.js";

// Format Adapters
export { parseWebVTT, parseVttTimestamp, extractSpeakerAndText } from "./adapters/webvtt.js";
export { parseSRT, parseSrtTimestamp } from "./adapters/srt.js";
export { parseGenericJson, normalizeTimeValue } from "./adapters/generic-json.js";

// Processing Pipeline Steps
export { normalizeSpeakers, canonicalizeSpeakerLabel } from "./normalize-speakers.js";
export { mergeUtterances, formatMilliseconds, countWords } from "./merge-utterances.js";
export { applyRoleHints } from "./apply-role-hints.js";
export { computeMetadata } from "./metadata.js";
export { validateUtterances, validateConversationBlocks, type ValidationResult } from "./validate.js";

import { RawUtterance, TranscriptParserOptions, ParsedTranscript } from "./types.js";
import { parseWebVTT } from "./adapters/webvtt.js";
import { parseSRT } from "./adapters/srt.js";
import { parseGenericJson } from "./adapters/generic-json.js";
import { normalizeSpeakers } from "./normalize-speakers.js";
import { mergeUtterances } from "./merge-utterances.js";
import { applyRoleHints } from "./apply-role-hints.js";
import { computeMetadata } from "./metadata.js";

export type SupportedFormat = "webvtt" | "vtt" | "srt" | "json";

/**
 * Autodetects input format and returns normalized format key.
 */
export function detectFormat(content: string | unknown): SupportedFormat {
  if (typeof content !== "string") {
    return "json";
  }

  const trimmed = content.trim();
  if (trimmed.startsWith("WEBVTT")) {
    return "webvtt";
  }

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    return "json";
  }

  // SRT signature: starts with number or contains "-->" with commas in timestamps
  if (/^\d+\s*\n\d{2}:\d{2}:\d{2}[,\.]\d{3}\s*-->/m.test(trimmed) || /-->\s*\d{2}:\d{2}:\d{2},\d{3}/.test(trimmed)) {
    return "srt";
  }

  // Default fallback to WebVTT if it contains timestamps
  if (trimmed.includes("-->")) {
    return "webvtt";
  }

  return "json";
}

/**
 * Parses raw transcript content (WebVTT, SRT, or Generic JSON) and executes the
 * complete deterministic structuring pipeline:
 * 1. Parse raw format into RawUtterance[]
 * 2. Optionally normalize speaker labels into standardized IDs
 * 3. Merge consecutive same-speaker fragments within gapThresholdMs
 * 4. Apply caller-supplied role hints (strictly leaves role null if unmapped)
 * 5. Compute conversation metadata and per-speaker metrics
 *
 * @param input Raw transcript string or parsed JSON object/array
 * @param options Configuration options (gapThresholdMs, roleMap, normalizeSpeakers, format)
 */
export function parseTranscript(
  input: string | unknown,
  options: TranscriptParserOptions & { format?: SupportedFormat } = {}
): ParsedTranscript {
  const format = options.format || detectFormat(input);
  let rawUtterances: RawUtterance[] = [];

  if (format === "webvtt" || format === "vtt") {
    rawUtterances = parseWebVTT(String(input));
  } else if (format === "srt") {
    rawUtterances = parseSRT(String(input));
  } else if (format === "json") {
    rawUtterances = parseGenericJson(input);
  } else {
    throw new Error(`Unsupported transcript format: ${format}`);
  }

  // Step 2: Speaker label normalization
  const normalizedUtterances = options.normalizeSpeakers !== false
    ? normalizeSpeakers(rawUtterances)
    : rawUtterances;

  // Step 3: Utterance merging
  const gapThreshold = options.gapThresholdMs ?? 2000;
  const mergedBlocks = mergeUtterances(normalizedUtterances, gapThreshold);

  // Step 4: Role hint application (STRICT: role is null if unmapped)
  const roleAppliedBlocks = applyRoleHints(mergedBlocks, options.roleMap);

  // Step 5: Mechanical metadata computation
  const metadata = computeMetadata(roleAppliedBlocks);

  return {
    blocks: roleAppliedBlocks,
    metadata,
    rawUtterances,
  };
}
