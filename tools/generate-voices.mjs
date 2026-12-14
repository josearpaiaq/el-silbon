#!/usr/bin/env node
// Pre-generates audio with ElevenLabs (one-time cost, no runtime calls; files are served with the game):
//   intro  → public/audio/intro/<n>.<lang>.mp3   narrated story lines ("intro.N" keys in src/i18n.ts)
//   barks  → public/audio/sfx/bark-<n>.mp3       dog barks (sound effects model)
//
// Usage:   node tools/generate-voices.mjs [intro] [barks]     (no args = both)
// Needs:   ELEVENLABS_API_KEY in the environment (never commit it), ffmpeg.
//          ELEVEN_VOICE_ES / ELEVEN_VOICE_EN: voice ids from your ElevenLabs Voice Library.
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

const API = "https://api.elevenlabs.io/v1";
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error("Set ELEVENLABS_API_KEY first (export it in your shell, not in a file of the repo).");

const MODEL = "eleven_multilingual_v2";
const VOICES = { es: process.env.ELEVEN_VOICE_ES, en: process.env.ELEVEN_VOICE_EN };
const BARKS = [
  "A single loud dog bark outdoors at night, medium-sized farm dog, close, dry, no music",
  "Two quick aggressive barks from a mongrel dog in an open field at night, no music",
  "A guard dog barking three times at a stranger, rural plains at night, slight distance, no music",
  "One deep warning bark followed by a low growl, farm dog at night, no music",
];

const TMP = join(tmpdir(), "silbon-voices");
mkdirSync(TMP, { recursive: true });

async function post(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} → ${res.status} ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Reads the "intro.N" lines of one language from src/i18n.ts. */
function introLines(lang) {
  const src = readFileSync("src/i18n.ts", "utf8");
  const block = src.slice(src.indexOf(lang === "es" ? "const es = {" : "const en: Record"));
  return [...block.matchAll(/"intro\.(\d)": "([^"]+)"/g)].slice(0, 6).map((m) => m[2]);
}

async function intro() {
  mkdirSync("public/audio/intro", { recursive: true });
  for (const lang of ["es", "en"]) {
    const voice = VOICES[lang];
    if (!voice) {
      console.log(`· skip intro ${lang}: set ELEVEN_VOICE_${lang.toUpperCase()}`);
      continue;
    }
    const lines = introLines(lang);
    for (const [i, text] of lines.entries()) {
      console.log(`→ intro ${i + 1}.${lang}`);
      const raw = join(TMP, `intro-${i + 1}.${lang}.mp3`);
      writeFileSync(
        raw,
        await post(`/text-to-speech/${voice}?output_format=mp3_44100_128`, {
          text,
          model_id: MODEL,
          // previous/next text keeps the intonation continuous across lines
          previous_text: lines[i - 1],
          next_text: lines[i + 1],
          voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35 },
        }),
      );
      // Light echo of the open plains + loudness normalization.
      ffmpeg(raw, "aecho=0.8:0.5:90|180:0.2|0.1,loudnorm=I=-18:TP=-2", `public/audio/intro/${i + 1}.${lang}.mp3`);
    }
  }
}

async function barks() {
  mkdirSync("public/audio/sfx", { recursive: true });
  for (const [i, text] of BARKS.entries()) {
    console.log(`→ bark-${i + 1}`);
    const raw = join(TMP, `bark-${i + 1}.mp3`);
    writeFileSync(raw, await post("/sound-generation", { text, duration_seconds: 1.5, prompt_influence: 0.6 }));
    // Trim the silence at both ends and normalize, so every bark starts right away.
    ffmpeg(
      raw,
      "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5",
      `public/audio/sfx/bark-${i + 1}.mp3`,
    );
  }
}

function ffmpeg(input, filter, output) {
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", input, "-af", filter, "-b:a", "96k", output]);
}

const tasks = process.argv.slice(2);
try {
  if (!tasks.length || tasks.includes("intro")) await intro();
  if (!tasks.length || tasks.includes("barks")) await barks();
  console.log("Done.");
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
