#!/usr/bin/env node
// Pre-generates every voice and sound effect with ElevenLabs (one-time cost, no runtime calls;
// the MP3 files are served with the game):
//   story    → public/audio/voice/<key>.<lang>.mp3     intro and night title cards ("intro.N" / "night.*" in src/core/i18n.ts)
//   endings  → public/audio/endings/<id>.<lang>.mp3    end-of-night narrations + the bone counting (tools/endings/*.txt),
//                                                      over the llano ambience
//   barks    → public/audio/sfx/bark-<n>.mp3           dog barks (sound effects model)
//
// Usage:   node tools/generate-voices.mjs [story] [endings] [barks] [only=<name>]   (no task = all)
// Needs:   ELEVENLABS_API_KEY in the environment (never commit it), ffmpeg.
//          ELEVEN_VOICE_ES / ELEVEN_VOICE_EN: voice ids from your ElevenLabs Voice Library.
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

const API = "https://api.elevenlabs.io/v1";
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error("Set ELEVENLABS_API_KEY first (export it in your shell, not in a file of the repo).");

const MODEL = "eleven_multilingual_v2";
const VOICES = { es: process.env.ELEVEN_VOICE_ES, en: process.env.ELEVEN_VOICE_EN };
const AMBIENCE = "public/audio/ambience-llano.mp3";
const BARKS = [
  "A single loud dog bark outdoors at night, medium-sized farm dog, close, dry, no music",
  "Two quick aggressive barks from a mongrel dog in an open field at night, no music",
  "A guard dog barking three times at a stranger, rural plains at night, slight distance, no music",
  "One deep warning bark followed by a low growl, farm dog at night, no music",
];
/** Calm narrator for the story; darker and less stable (more expressive) for the endings and the counting. */
const NARRATOR = { stability: 0.45, similarity_boost: 0.8, style: 0.35 };
const DARK = { stability: 0.3, similarity_boost: 0.8, style: 0.6 };

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("only="))?.slice(5);
const tasks = args.filter((a) => !a.startsWith("only="));
const wanted = (name) => !only || name.startsWith(only);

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

function speak(lang, text, settings, context = {}) {
  return post(`/text-to-speech/${VOICES[lang]}?output_format=mp3_44100_128`, {
    text,
    model_id: MODEL,
    voice_settings: settings,
    ...context, // previous_text / next_text keep the intonation continuous across lines
  });
}

/** Reads the voiced lines ("intro.N", "night.*") of one language from src/core/i18n.ts. */
function storyLines(lang) {
  const src = readFileSync("src/core/i18n.ts", "utf8");
  const start = src.indexOf(lang === "es" ? "const es = {" : "const en: Record");
  const end = src.indexOf("\n};", start);
  const block = src.slice(start, end);
  return [...block.matchAll(/"((?:intro\.\d)|(?:night\.\d[ab]))": "([^"]+)"/g)].map((m) => ({ key: m[1], text: m[2] }));
}

async function story() {
  mkdirSync("public/audio/voice", { recursive: true });
  for (const lang of ["es", "en"]) {
    if (!VOICES[lang]) {
      console.log(`· skip story ${lang}: set ELEVEN_VOICE_${lang.toUpperCase()}`);
      continue;
    }
    const lines = storyLines(lang);
    for (const [i, { key, text }] of lines.entries()) {
      if (!wanted(key)) continue;
      console.log(`→ ${key}.${lang}`);
      const raw = join(TMP, `${key}.${lang}.mp3`);
      writeFileSync(raw, await speak(lang, text, NARRATOR, { previous_text: lines[i - 1]?.text, next_text: lines[i + 1]?.text }));
      // Light echo of the open plains + loudness normalization.
      ffmpeg(["-i", raw, "-af", "aecho=0.8:0.5:90|180:0.2|0.1,loudnorm=I=-18:TP=-2"], `public/audio/voice/${key}.${lang}.mp3`);
    }
  }
}

async function endings() {
  mkdirSync("public/audio/endings", { recursive: true });
  for (const file of readdirSync("tools/endings").filter((f) => f.endsWith(".txt"))) {
    const name = file.slice(0, -4); // e.g. open-plain.es
    const lang = name.split(".").pop();
    if (!VOICES[lang] || !wanted(name)) continue;
    console.log(`→ ${name}`);
    const raw = join(TMP, `${name}.mp3`);
    writeFileSync(raw, await speak(lang, readFileSync(`tools/endings/${file}`, "utf8").trim(), DARK));
    // 1.5 s of ambience first, light echo, 2.5 s tail, all over the looping llano ambience.
    ffmpeg(
      [
        "-i", raw, "-stream_loop", "-1", "-i", AMBIENCE, "-filter_complex",
        "[0]adelay=1500|1500,aecho=0.8:0.6:120|240:0.3|0.15,loudnorm=I=-17:TP=-2,apad=pad_dur=2.5[v];[1]volume=0.8[a];[v][a]amix=inputs=2:normalize=0:duration=first[m]",
        "-map", "[m]",
      ],
      `public/audio/endings/${name}.mp3`,
    );
  }
}

async function barks() {
  mkdirSync("public/audio/sfx", { recursive: true });
  for (const [i, text] of BARKS.entries()) {
    if (!wanted(`bark-${i + 1}`)) continue;
    console.log(`→ bark-${i + 1}`);
    const raw = join(TMP, `bark-${i + 1}.mp3`);
    writeFileSync(raw, await post("/sound-generation", { text, duration_seconds: 1.5, prompt_influence: 0.6 }));
    // Trim the silence at both ends and normalize, so every bark starts right away.
    ffmpeg(
      [
        "-i", raw, "-af",
        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5",
      ],
      `public/audio/sfx/bark-${i + 1}.mp3`,
    );
  }
}

function ffmpeg(args, output) {
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args, "-b:a", "96k", output]);
}

try {
  if (!tasks.length || tasks.includes("story")) await story();
  if (!tasks.length || tasks.includes("endings")) await endings();
  if (!tasks.length || tasks.includes("barks")) await barks();
  console.log("Done.");
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
