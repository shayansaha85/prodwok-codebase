#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
ARCH="$(uname -m)"

case "$ARCH" in
  arm64|aarch64) BIN="$DIR/.bin/prodwok-arm64" ;;
  x86_64)        BIN="$DIR/.bin/prodwok-amd64" ;;
  *)
    echo "Unsupported Mac architecture: $ARCH"
    exit 1
    ;;
esac

if [ ! -f "$BIN" ]; then
  echo "prodwok launcher binary not found: $BIN"
  exit 1
fi

chmod +x "$BIN" 2>/dev/null || true
xattr -d com.apple.quarantine "$BIN" 2>/dev/null || true

exec "$BIN" "$@"
