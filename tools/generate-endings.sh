#!/usr/bin/env bash
# Pre-generates the narrated endings with Amazon Polly (one-time cost, no runtime calls),
# adds a light echo and mixes them over the llano ambience with ffmpeg.
#
# Usage:  tools/generate-endings.sh [ending-id ...]   (no args = all endings)
# Input:  tools/endings/<id>.<lang>.ssml
# Output: public/audio/endings/<id>.<lang>.mp3   (static files served with the game)
# Needs:  AWS CLI (profile aws2) and ffmpeg.
set -euo pipefail
cd "$(dirname "$0")/.."

export AWS_PROFILE="${AWS_PROFILE:-aws2}" AWS_REGION="${AWS_REGION:-us-east-2}"
VOICE_es="${VOICE_es:-Penelope}"  # es-US, standard engine (only engine available in us-east-2)
VOICE_en="${VOICE_en:-Joanna}"    # en-US, standard engine
AMBIENCE=public/audio/ambience-llano.mp3
OUT=public/audio/endings
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

files=()
if [ $# -eq 0 ]; then files=(tools/endings/*.ssml); else
  for id in "$@"; do files+=(tools/endings/"$id".*.ssml); done
fi

for ssml in "${files[@]}"; do
  name=$(basename "$ssml" .ssml)  # e.g. open-plain.es
  lang=${name##*.}
  voice_var="VOICE_$lang"; voice=${!voice_var}
  echo "→ $name ($voice)"
  aws polly synthesize-speech --engine standard --voice-id "$voice" \
    --text-type ssml --text "file://$ssml" --output-format mp3 "$TMP/$name.mp3" >/dev/null
  # Voice: 1.5 s of ambience first, light echo, 2.5 s tail. Ambience loops under it.
  ffmpeg -loglevel error -y -i "$TMP/$name.mp3" -stream_loop -1 -i "$AMBIENCE" -filter_complex \
    "[0]adelay=1500|1500,aecho=0.8:0.6:120|240:0.3|0.15,volume=1.2,apad=pad_dur=2.5[v];[1]volume=1.0[a];[v][a]amix=inputs=2:normalize=0:duration=first[m]" \
    -map "[m]" -b:a 80k "$OUT/$name.mp3"
done
echo "Done → $OUT"
