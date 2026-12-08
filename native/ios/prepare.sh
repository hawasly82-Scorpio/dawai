#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p Sounds
for pack in ../../lang-*.json;do
 code=${pack##*lang-};code=${code%.json}
 python3 -c 'import json,sys,base64;sys.stdout.buffer.write(base64.b64decode(json.load(open(sys.argv[1]))["voice"].split(",")[1]))' "$pack" >"Sounds/voice_$code.mp3"
 afconvert -f caff -d LEI16 "Sounds/voice_$code.mp3" "Sounds/voice_$code.caf"
 rm "Sounds/voice_$code.mp3"
done
xcodegen generate
