/**
 * Types for @peerbits/transcript-parser.
 * Deterministic post-diarization transcript structuring.
 * Strictly rule-based — zero AI/LLM role inference or content parsing.
 */

export type SpeakerRole = "clinician" | "patient" | "caregiver" | "other";

export interface RawUtterance {
  /** Raw speaker label as provided by the upstream ASR/diarization engine */
  speaker: string;
  /** Transcribed text content of the utterance */
  text: string;
  /** Start time in milliseconds from conversation start */
  startTime: number;
  /** End time in milliseconds from conversation start */
  endTime: number;
  /** Optional raw cue identifier */
  id?: string;
}

export interface ConversationBlock {
  /** Clean, normalized internal speaker identifier (e.g. "speaker_1") */
  speakerId: string;
  /**
   * Speaker role (e.g. "clinician", "patient").
   * STRICT GUARDRAIL: Only populated if explicitly provided in caller-supplied role mapping.
   * MUST remain null if unmapped. Never inferred from conversation content.
   */
  role: SpeakerRole | null;
  /** Consolidated utterance text */
  text: string;
  /** Start time in milliseconds from conversation start */
  startTime: number;
  /** End time in milliseconds from conversation start */
  endTime: number;
  /** Formatted start time string (HH:MM:SS.mmm) */
  startTimeFormatted?: string;
  /** Formatted end time string (HH:MM:SS.mmm) */
  endTimeFormatted?: string;
  /** Word count for this conversation block */
  wordCount: number;
  /** Number of raw fragments merged into this block */
  fragmentCount: number;
}

export interface SpeakerStats {
  speakerId: string;
  role: SpeakerRole | null;
  turnCount: number;
  wordCount: number;
  totalSpeakingTimeMs: number;
  speakingTimePercentage: number;
}

export interface ConversationMetadata {
  /** Total conversation duration in milliseconds */
  totalDurationMs: number;
  /** Formatted total duration (HH:MM:SS.mmm) */
  totalDurationFormatted: string;
  /** Total number of structured conversation blocks */
  turnCount: number;
  /** Total word count across all blocks */
  totalWordCount: number;
  /** Total number of distinct speakers identified */
  speakerCount: number;
  /** Total number of speaker turn transitions/changes */
  speakerChangeCount: number;
  /** Per-speaker granular statistics */
  speakerStats: Record<string, SpeakerStats>;
}

export type SpeakerRoleMap = Record<string, SpeakerRole>;

export interface TranscriptParserOptions {
  /**
   * Maximum time gap in milliseconds between consecutive fragments by the same speaker
   * to merge into a single conversation block. Default: 2000ms.
   */
  gapThresholdMs?: number;
  /**
   * Optional explicit mapping of normalized speaker IDs or raw labels to roles.
   * If not supplied, or if a speaker is not mapped, role is strictly null.
   */
  roleMap?: SpeakerRoleMap;
  /**
   * Whether to normalize speaker labels into standardized IDs (e.g. "speaker_1").
   * Default: true.
   */
  normalizeSpeakers?: boolean;
}

export interface ParsedTranscript {
  /** Structured conversation blocks */
  blocks: ConversationBlock[];
  /** Mechanical conversation metrics and statistics */
  metadata: ConversationMetadata;
  /** Raw utterances as extracted from source format */
  rawUtterances: RawUtterance[];
}

export interface TranscriptFormatAdapter {
  name: string;
  parse: (input: string) => RawUtterance[];
}
