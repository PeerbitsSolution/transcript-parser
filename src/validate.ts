/**
 * Validation helpers for @peerbits/transcript-parser.
 * Confirms structural integrity of raw utterances and parsed conversation blocks.
 */

import { RawUtterance, ConversationBlock } from "./types.js";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates a list of RawUtterance objects.
 */
export function validateUtterances(utterances: RawUtterance[]): ValidationResult {
  const errors: string[] = [];

  if (!Array.isArray(utterances)) {
    return { valid: false, errors: ["Utterances must be an array"] };
  }

  if (utterances.length === 0) {
    return { valid: false, errors: ["Utterance list is empty"] };
  }

  for (let i = 0; i < utterances.length; i++) {
    const u = utterances[i];
    if (!u || typeof u !== "object") {
      errors.push(`Utterance at index ${i} is not a valid object`);
      continue;
    }

    if (typeof u.speaker !== "string" || !u.speaker.trim()) {
      errors.push(`Utterance at index ${i} has invalid or missing speaker label`);
    }

    if (typeof u.text !== "string" || !u.text.trim()) {
      errors.push(`Utterance at index ${i} has empty text`);
    }

    if (typeof u.startTime !== "number" || isNaN(u.startTime) || u.startTime < 0) {
      errors.push(`Utterance at index ${i} has invalid startTime: ${u.startTime}`);
    }

    if (typeof u.endTime !== "number" || isNaN(u.endTime) || u.endTime < 0) {
      errors.push(`Utterance at index ${i} has invalid endTime: ${u.endTime}`);
    }

    if (u.endTime < u.startTime) {
      errors.push(
        `Utterance at index ${i} has endTime (${u.endTime}ms) earlier than startTime (${u.startTime}ms)`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validates structured ConversationBlock objects.
 */
export function validateConversationBlocks(blocks: ConversationBlock[]): ValidationResult {
  const errors: string[] = [];

  if (!Array.isArray(blocks)) {
    return { valid: false, errors: ["Conversation blocks must be an array"] };
  }

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b || typeof b !== "object") {
      errors.push(`Block at index ${i} is not a valid object`);
      continue;
    }

    if (!b.speakerId) {
      errors.push(`Block at index ${i} is missing speakerId`);
    }

    if (!b.text) {
      errors.push(`Block at index ${i} has empty text`);
    }

    if (b.endTime < b.startTime) {
      errors.push(`Block at index ${i} has endTime earlier than startTime`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
