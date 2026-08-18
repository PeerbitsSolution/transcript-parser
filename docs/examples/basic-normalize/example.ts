import { parseTranscript } from "../../../src/index.js";

const sampleVtt = `WEBVTT

00:00:01.000 --> 00:00:03.000
<v Speaker 1>Good morning. How can I help you today?</v>

00:00:03.200 --> 00:00:05.500
<v Speaker 1>I have your latest lab results here.</v>

00:00:06.000 --> 00:00:08.500
<v Speaker 2>Good morning doctor. I wanted to review my blood pressure numbers.</v>`;

// Parse and structure with explicit role mapping
const result = parseTranscript(sampleVtt, {
  gapThresholdMs: 2000,
  roleMap: {
    speaker_1: "clinician",
    speaker_2: "patient",
  },
});

console.log("Structured Blocks:", JSON.stringify(result.blocks, null, 2));
console.log("Metadata:", JSON.stringify(result.metadata, null, 2));
