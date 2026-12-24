#!/usr/bin/env bash
# Generate the IVR prompt .wav files with ffmpeg's flite TTS.
# Output: sounds/*.wav  (mounted into FreeSWITCH as ivr/*.wav)
#
# These are robotic placeholder prompts — record real ones
# (any language) and drop them in ./sounds with the same names.
set -euo pipefail
cd "$(dirname "$0")/.."

OUT=sounds
mkdir -p "$OUT"

say() { # $1=name  $2=text
  ffmpeg -y -loglevel error \
    -f lavfi -i "flite=text='$2':voice=slt" \
    -ar 8000 -ac 1 -c:a pcm_s16le "$OUT/$1.wav"
  echo "  $OUT/$1.wav"
}

say q1        "Welcome to the Debo survey. On a scale of 1 to 5, how would you rate your experience? Press a digit now."
say q2        "Thank you. Was the agent helpful? Press 1 for yes, or 2 for no."
say q3        "Almost done. Please enter your 4 digit customer code now."
say invalid   "Sorry, that was not a valid answer. Please try again."
say thanks    "Thank you for participating. Goodbye."

echo "Done. Files in $OUT/"
