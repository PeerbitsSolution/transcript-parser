import { describe, it, expect } from "vitest";
import { parseWebVTT, parseVttTimestamp, extractSpeakerAndText } from "../src/adapters/webvtt.js";
import { parseSRT, parseSrtTimestamp } from "../src/adapters/srt.js";
import { parseGenericJson, normalizeTimeValue } from "../src/adapters/generic-json.js";
import { parseTranscript } from "../src/index.js";
import * as fs from "node:fs";
import * as path from "node:path";

describe("transcript-parser: format adapters", () => {
  const validDir = path.resolve(__dirname, "../fixtures/valid");
  const invalidDir = path.resolve(__dirname, "../fixtures/invalid");

  it("WebVTT parses standard cues and voice tags into RawUtterance[]", () => {
    const vttContent = fs.readFileSync(path.join(validDir, "sample.vtt"), "utf-8");
    const utterances = parseWebVTT(vttContent);

    expect(utterances).toHaveLength(5);
    expect(utterances[0]).toEqual({
      id: undefined,
      speaker: "Speaker 1",
      text: "Good morning. How are you feeling today?",
      startTime: 1000,
      endTime: 3200,
    });
    expect(utterances[2].speaker).toBe("Speaker 2");
    expect(utterances[2].startTime).toBe(6000);
    expect(utterances[2].endTime).toBe(8500);
  });

  it("WebVTT handles cue numbers, comments, and cue settings", () => {
    const customVtt = `WEBVTT
NOTE This is a header comment block

1
00:01.000 --> 00:03.500 position:10% align:left
Doctor: Please take a seat.

NOTE mid-transcript note

2
00:04.000 --> 00:06.000
Patient: Thank you, doctor.`;

    const result = parseWebVTT(customVtt);
    expect(result).toHaveLength(2);
    expect(result[0].speaker).toBe("Doctor");
    expect(result[0].text).toBe("Please take a seat.");
    expect(result[0].startTime).toBe(1000);
    expect(result[0].endTime).toBe(3500);
    expect(result[1].speaker).toBe("Patient");
    expect(result[1].startTime).toBe(4000);
  });

  it("SRT parses index lines, timestamps with commas, and bracketed speakers", () => {
    const srtContent = fs.readFileSync(path.join(validDir, "sample.srt"), "utf-8");
    const utterances = parseSRT(srtContent);

    expect(utterances).toHaveLength(5);
    expect(utterances[0].speaker).toBe("Speaker 1");
    expect(utterances[0].startTime).toBe(1000);
    expect(utterances[0].endTime).toBe(3200);
    expect(utterances[2].speaker).toBe("Speaker 2");
    expect(utterances[2].startTime).toBe(6000);
  });

  it("Generic JSON parses array of utterance objects with multiple key conventions", () => {
    const jsonContent = fs.readFileSync(path.join(validDir, "sample.json"), "utf-8");
    const utterances = parseGenericJson(jsonContent);

    expect(utterances).toHaveLength(5);
    expect(utterances[0].speaker).toBe("Speaker 1");
    expect(utterances[0].startTime).toBe(1000);
    expect(utterances[0].endTime).toBe(3200);
    expect(utterances[0].id).toBe("utt-1");
  });

  it("Generic JSON handles object wrappers ({ utterances: [...] }) and seconds timestamps", () => {
    const payload = {
      utterances: [
        { speakerLabel: "Dr. Smith", content: "Blood pressure is 120 over 80.", start: 1.5, end: 4.2 },
        { speakerLabel: "Patient", content: "That is great news.", start: 5.0, end: 6.8 },
      ],
    };

    const utterances = parseGenericJson(payload);
    expect(utterances).toHaveLength(2);
    expect(utterances[0].speaker).toBe("Dr. Smith");
    expect(utterances[0].startTime).toBe(1500);
    expect(utterances[0].endTime).toBe(4200);
  });

  it("Timestamp parsers throw error on malformed strings", () => {
    expect(() => parseVttTimestamp("invalid")).toThrow(/Invalid WebVTT timestamp/);
    expect(() => parseSrtTimestamp("00:12")).toThrow(/Invalid SRT timestamp/);
    expect(() => normalizeTimeValue(-5)).toThrow(/Invalid numeric timestamp/);
  });

  it("Throws error when WebVTT has end time before start time", () => {
    const invalidVtt = fs.readFileSync(path.join(invalidDir, "malformed-timestamps.vtt"), "utf-8");
    expect(() => parseWebVTT(invalidVtt)).toThrow(/earlier than startTime/);
  });

  it("parseTranscript pipeline autodetects format and returns full structured result", () => {
    const vttContent = fs.readFileSync(path.join(validDir, "sample.vtt"), "utf-8");
    const res = parseTranscript(vttContent);

    expect(res.blocks.length).toBeGreaterThan(0);
    expect(res.metadata.turnCount).toBe(res.blocks.length);
    expect(res.rawUtterances.length).toBe(5);
  });
});
