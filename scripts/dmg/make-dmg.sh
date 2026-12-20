#!/bin/bash
# Kullanım: scripts/dmg/make-dmg.sh "<.app yolu>" "<çıkış.dmg>"
# Arka planlı, simgeleri yerleşik .dmg üretir. dmgbuild gerekir: pip install dmgbuild
set -euo pipefail
APP="$1"; OUT="$2"; D="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
tiffutil -cathidpicheck "$D/background.png" "$D/background@2x.png" -out "$TMP/background.tiff"
rm -f "$OUT"
dmgbuild -s "$D/settings.py" -D app="$APP" -D bg="$TMP/background.tiff" "Sıddık PDF" "$OUT"
rm -rf "$TMP"
