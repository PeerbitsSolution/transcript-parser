/**
 * WebVTT format adapter for @peerbits/transcript-parser.
 * Grounded in the W3C WebVTT (Web Video Text Tracks) specification.
 * Parses already-diarized WebVTT text into RawUtterance[].
 */

import { RawUtterance } from "../types.js";

/**
 * Parses timestamp string (HH:MM:SS.mmm or MM:SS.mmm) into milliseconds.
 */
export function parseVttTimestamp(timestamp: string): number {
  const clean = timestamp.trim();
  const parts = clean.split(":");
  if (parts.length === 3) {
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    const secondsParts = parts[2].split(/[\.,]/);
    const seconds = parseInt(secondsParts[0], 10);
    const millis = parseInt((secondsParts[1] || "0").padEnd(3, "0").slice(0, 3), 10);

    if (isNaN(hours) || isNaN(minutes) || isNaN(seconds) || isNaN(millis)) {
      throw new Error(`Invalid WebVTT timestamp format: "${timestamp}"`);
    }
    return (hours * 3600 + minutes * 60 + seconds) * 1000 + millis;
  } else if (parts.length === 2) {
    const minutes = parseInt(parts[0], 10);
    const secondsParts = parts[1].split(/[\.,]/);
    const seconds = parseInt(secondsParts[0], 10);
    const millis = parseInt((secondsParts[1] || "0").padEnd(3, "0").slice(0, 3), 10);

    if (isNaN(minutes) || isNaN(seconds) || isNaN(millis)) {
      throw new Error(`Invalid WebVTT timestamp format: "${timestamp}"`);
    }
    return (minutes * 60 + seconds) * 1000 + millis;
  }
  throw new Error(`Invalid WebVTT timestamp format: "${timestamp}"`);
}

/**
 * Strips formatting/voice tags and extracts speaker name if present.
 */
export function extractSpeakerAndText(rawText: string): { speaker: string; text: string } {
  let text = rawText.trim();
  let speaker = "";

  // 1. Check WebVTT voice span syntax: <v Speaker Name>Text</v> or <v.class Speaker Name>Text
  const voiceTagMatch = text.match(/^<v(?:\.[^ >]+)?\s+([^>]+)>(.*)$/is);
  if (voiceTagMatch) {
    speaker = voiceTagMatch[1].trim();
    text = voiceTagMatch[2].replace(/<\/v>/gi, "").trim();
  } else {
    // 2. Check prefix syntax: "Speaker Name: Text" or "[Speaker Name] Text"
    const prefixMatch = text.match(/^(?:\[([^\]]+)\]|([A-Za-z0-9_\-\s\.\',()]+?))\s*:\s*(.*)$/s);
    if (prefixMatch) {
      speaker = (prefixMatch[1] || prefixMatch[2]).trim();
      text = prefixMatch[3].trim();
    } else {
      const bracketMatch = text.match(/^\[([^\]]+)\]\s*(.*)$/s);
      if (bracketMatch) {
        speaker = bracketMatch[1].trim();
        text = bracketMatch[2].trim();
      }
    }
  }

  // Strip remaining HTML-like tags (e.g. <b>, <i>, <c.class>)
  text = text.replace(/<[^>]+>/g, "").trim();

  // If no speaker could be parsed from text, default to "Unknown"
  if (!speaker) {
    speaker = "Unknown";
  }

  return { speaker, text };
}

/**
 * Parses a WebVTT transcript string into RawUtterance[].
 */
export function parseWebVTT(content: string): RawUtterance[] {
  if (!content || typeof content !== "string") {
    throw new Error("WebVTT input must be a non-empty string");
  }

  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");

  // Check WebVTT header
  const firstNonEmpty = lines.find((l) => l.trim().length > 0);
  if (!firstNonEmpty || !firstNonEmpty.trim().startsWith("WEBVTT")) {
    throw new Error("Invalid WebVTT file: Missing 'WEBVTT' signature header");
  }

  const utterances: RawUtterance[] = [];
  let i = 0;

  // Skip header lines until empty line
  while (i < lines.length && lines[i].trim() !== "") {
    i++;
  }

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Skip WebVTT comments (NOTE blocks)
    if (line.startsWith("NOTE")) {
      while (i < lines.length && lines[i].trim() !== "") {
        i++;
      }
      continue;
    }

    let cueId: string | undefined;
    let timingLine = line;

    // If current line does not contain arrow, it might be a Cue Identifier
    if (!line.includes("-->")) {
      cueId = line;
      i++;
      if (i >= lines.length) break;
      timingLine = lines[i].trim();
    }

    if (!timingLine.includes("-->")) {
      i++;
      continue;
    }

    const [startStr, ...restParts] = timingLine.split("-->");
    const endAndSettings = restParts.join("-->").trim();
    const endStr = endAndSettings.split(/\s+/)[0]; // strip cue settings like line:0% align:start

    const startTime = parseVttTimestamp(startStr);
    const endTime = parseVttTimestamp(endStr);

    if (endTime < startTime) {
      throw new Error(`Invalid WebVTT cue: endTime (${endTime}ms) is earlier than startTime (${startTime}ms)`);
    }

    i++;
    const textLines: string[] = [];
    while (i < lines.length && lines[i].trim() !== "") {
      textLines.push(lines[i]);
      i++;
    }

    const rawBlockText = textLines.join(" ");
    const { speaker, text } = extractSpeakerAndText(rawBlockText);

    if (text) {
      utterances.push({
        id: cueId,
        speaker,
        text,
        startTime,
        endTime,
      });
    }
  }

  return utterances;
}
