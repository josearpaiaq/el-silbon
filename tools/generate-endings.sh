#!/usr/bin/env bash
# Pre-generates the narrated death endings with Amazon Polly (one-time cost),
# then adds a ghostly effect with ffmpeg (lower pitch, echo, muffled highs).
#
# Usage:  tools/generate-endings.sh [ending-id ...]   (no args = all endings)
# Input:  tools/endings/<id>.<lang>.ssml
# Output: public/audio/endings/<id>.<lang>.mp3   (served as static files by the game)
# Needs:  AWS CLI (profile aws2) and ffmpeg.
set -euo pipefail
cd "$(dirname "$0")/.."

export AWS_PROFILE="${AWS_PROFILE:-aws2}" AWS_REGION="${AWS_REGION:-us-east-2}"
VOICE_es="${VOICE_es:-Miguel}"   # es-US, standard engine (supports whispered effect)
VOICE_en="${VOICE_en:-Matthew}"  # en-US, standard engine
OUT=public/audio/endings
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

files=()
if [ $# -eq 0 ]; then files=(tools/endings/*.ssml); else
  for id in "$@"; do files+=(tools/endings/"$id".*.ssml); done
fi

for ssml in "${files[@]}"; do
  name=$(basename "$ssml" .ssml)           # e.g. open-plain.es
  lang=${name##*.}
  voice_var="VOICE_$lang"; voice=${!voice_var}
  echo "→ $name ($voice)"
  aws polly synthesize-speech --engine standard --voice-id "$voice" \
    --text-type ssml --text "file://$ssml" --output-format mp3 "$TMP/$name.raw.mp3" >/dev/null
  # Pitch down ~12% keeping duration, add a cave-like echo and muffle the highs.
  ffmpeg -loglevel error -y -i "$TMP/$name.raw.mp3" -af \
    "asetrate=22050*0.88,aresample=22050,atempo=1/0.88,aecho=0.8:0.6:90|180:0.35|0.2,lowpass=f=3800,volume=1.6" \
    -b:a 64k "$OUT/$name.mp3"
  cp "$TMP/$name.raw.mp3" "$OUT/$name.raw.mp3" 2>/dev/null || true
done
echo "Done → $OUT"
