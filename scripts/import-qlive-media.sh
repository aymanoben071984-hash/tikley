#!/usr/bin/env bash
set -euo pipefail

MEDIA_URL="https://filebin.net/978e7f2c35299a3cd15091ed/q-live-media.zip"
EXPECTED_SHA256="df97f39b670b5f1c940c82a4c574a8cb8d7dff028957b54c922876136a276820"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

curl --fail --location --retry 3 --retry-delay 2 "$MEDIA_URL" -o "$WORK/q-live-media.zip"
printf '%s  %s\n' "$EXPECTED_SHA256" "$WORK/q-live-media.zip" | sha256sum --check --status
mkdir "$WORK/extracted"
unzip -q "$WORK/q-live-media.zip" -d "$WORK/extracted"

DEST="public/q-live/media"
mkdir -p "$DEST/artwork" "$DEST/motion" "$DEST/covers/jpeg" "$DEST/covers/png" "$DEST/brand"

copy_matches() {
  local pattern="$1" target="$2" expected="$3"
  mapfile -t found < <(find "$WORK/extracted" -type f -path "$pattern" | sort)
  if [ "${#found[@]}" -ne "$expected" ]; then
    echo "Expected $expected files for $pattern, found ${#found[@]}" >&2
    exit 1
  fi
  for file in "${found[@]}"; do cp "$file" "$target/$(basename "$file")"; done
}

# Game art only. The four third-party reference avatars and screenshots are
# deliberately excluded because the source documentation does not grant
# redistribution rights for them.
copy_matches '*/q-live-media/WEBP/games/*.webp' "$DEST/artwork" 11
copy_matches '*/q-live-media/WEBP/dragon-hero.webp' "$DEST/artwork" 1
copy_matches '*/q-live-media/JPEG/games/*.jpg' "$DEST/covers/jpeg" 12
copy_matches '*/q-live-media/PNG/games/*.png' "$DEST/covers/png" 12
copy_matches '*/q-live-media/GIF/motion/*.gif' "$DEST/motion" 12
copy_matches '*/q-live-media/MP4/motion/*.mp4' "$DEST/motion" 12
copy_matches '*/q-live-media/SVG/icon.svg' "$DEST/brand" 1

cat > "$DEST/README.md" <<'EOF'
# Q Live original artwork

These files are byte-for-byte copies of the Q Live media release supplied with
the integration source. The imported set includes the 12 original game
artworks (WebP, JPEG and PNG), all 12 animated GIF previews, all 12 MP4
artwork loops, and the Q Live icon.

The original GIF/MP4 files are looping artwork previews, not gameplay
recordings. The four profile avatars and reference screenshots were excluded:
the source documentation explicitly says the avatar artwork remains the
property of its original rights holders and does not grant redistribution
rights.

The media-only source archive was verified against its published SHA-256:
df97f39b670b5f1c940c82a4c574a8cb8d7dff028957b54c922876136a276820
EOF

node - <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = 'public/q-live/media';
const files = [];
for (const folder of ['artwork','covers/jpeg','covers/png','motion','brand']) {
  for (const name of fs.readdirSync(path.join(root,folder)).sort()) {
    const file = path.join(root,folder,name);
    const stat = fs.statSync(file);
    if (!stat.isFile()) continue;
    files.push({path:'/'+file.replaceAll('\\\\','/'),bytes:stat.size,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')});
  }
}
fs.writeFileSync(path.join(root,'manifest.json'), JSON.stringify({source:'Q Live supplied media release',assets:files},null,2)+'\n');
console.log('Imported and hashed',files.length,'Q Live original game assets.');
NODE
