/**
 * ⚠️ THE FILE TO REVIEW MOST CAREFULLY IN THIS REPO — see handover doc §2 and §13.
 *
 * applyRoleHints(blocks, roleMap?): sets role ONLY where the caller
 * supplied an explicit speakerId -> role mapping. Every other block's
 * role MUST stay null.
 *
 * CRITICAL GUARDRAIL:
 * DO NOT infer role from utterance content, speaking order, vocabulary,
 * or any heuristic — not even a "obviously the clinician said this" pattern.
 * Adding content-based role inference here is a defect, not an improvement.
 * Grounded in the explicit deterministic design of @peerbits/transcript-parser.
 */

import { ConversationBlock, SpeakerRoleMap, SpeakerRole } from "./types.js";

/**
 * Applies explicit caller-supplied role mappings to conversation blocks.
 *
 * If no roleMap is provided, or if a block's speakerId is not found in roleMap,
 * the block's role property STRICTLY remains null.
 *
 * @param blocks Array of ConversationBlock objects
 * @param roleMap Optional lookup map of speakerId (or normalized speaker label) to SpeakerRole
 * @returns Array of ConversationBlock objects with role assigned ONLY when explicitly mapped
 */
export function applyRoleHints(
  blocks: ConversationBlock[],
  roleMap?: SpeakerRoleMap
): ConversationBlock[] {
  if (!roleMap || Object.keys(roleMap).length === 0) {
    return blocks.map((block) => ({
      ...block,
      role: null,
    }));
  }

  // Pre-normalize roleMap keys (lowercase, trimmed) for resilient matching
  const normalizedMap = new Map<string, SpeakerRole>();
  for (const [key, value] of Object.entries(roleMap)) {
    if (value) {
      normalizedMap.set(key.trim().toLowerCase(), value);
    }
  }

  return blocks.map((block) => {
    const directMatch = roleMap[block.speakerId];
    if (directMatch) {
      return { ...block, role: directMatch };
    }

    const lowerMatch = normalizedMap.get(block.speakerId.toLowerCase());
    if (lowerMatch) {
      return { ...block, role: lowerMatch };
    }

    // Unmapped speaker: role strictly remains null
    return {
      ...block,
      role: null,
    };
  });
}
