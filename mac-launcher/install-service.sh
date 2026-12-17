#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
OS="$(uname -s)"
ARCH="$(uname -m)"

case "$OS" in
  Darwin) OS_TAG="darwin" ;;
  Linux)  OS_TAG="linux" ;;
  *)
    echo "Unsupported OS: $OS"
    exit 1
    ;;
esac

case "$ARCH" in
  arm64|aarch64) ARCH_TAG="arm64" ;;
  x86_64)        ARCH_TAG="amd64" ;;
  *)
    echo "Unsupported CPU architecture: $ARCH"
    exit 1
    ;;
esac

SRC_BIN="$DIR/.bin/prodwok-${OS_TAG}-${ARCH_TAG}"
if [ ! -f "$SRC_BIN" ]; then
  echo "prodwok binary not found: $SRC_BIN"
  exit 1
fi

if [ "$OS" = "Linux" ]; then
  if [ "$(id -u)" -ne 0 ]; then
    exec sudo bash "$DIR/$(basename "$0")" "$@"
  fi

  TARGET_USER="${SUDO_USER:-$USER}"
  TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"

  install -m 0755 "$SRC_BIN" /usr/local/bin/prodwok

  cat <<EOF > /etc/systemd/system/prodwok.service
[Unit]
Description=prodwok local productivity server
After=network.target

[Service]
Type=simple
User=${TARGET_USER}
Environment=HOME=${TARGET_HOME}
ExecStart=/usr/local/bin/prodwok --no-open
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  systemctl enable --now prodwok

  echo ""
  echo "prodwok service installed and started!"
  echo "Open in browser: http://127.0.0.1:47291/"
  echo "Commands: sudo systemctl start|stop|restart|status prodwok"
else
  xattr -d com.apple.quarantine "$SRC_BIN" 2>/dev/null || true

  DEST_BIN="$HOME/.local/bin/prodwok"
  PLIST_DIR="$HOME/Library/LaunchAgents"
  PLIST="$PLIST_DIR/com.prodwok.server.plist"
  LOG_DIR="$HOME/Library/Logs"

  mkdir -p "$HOME/.local/bin" "$PLIST_DIR" "$LOG_DIR"
  cp "$SRC_BIN" "$DEST_BIN"
  chmod 0755 "$DEST_BIN"
  xattr -d com.apple.quarantine "$DEST_BIN" 2>/dev/null || true

  cat <<EOF > "$PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.prodwok.server</string>
  <key>ProgramArguments</key>
  <array>
    <string>${DEST_BIN}</string>
    <string>--no-open</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${LOG_DIR}/prodwok.log</string>
  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/prodwok.err.log</string>
</dict>
</plist>
EOF

  UID_NUM="$(id -u)"
  launchctl bootout "gui/${UID_NUM}" "$PLIST" 2>/dev/null || true
  launchctl bootstrap "gui/${UID_NUM}" "$PLIST"
  launchctl kickstart -k "gui/${UID_NUM}/com.prodwok.server"

  echo ""
  echo "prodwok background service installed and started!"
  echo "Open in browser: http://127.0.0.1:47291/"
  echo "Start: launchctl kickstart -k gui/${UID_NUM}/com.prodwok.server"
  echo "Stop:  launchctl bootout gui/${UID_NUM} $PLIST"
fi
