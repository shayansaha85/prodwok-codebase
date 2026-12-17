prodwok for macOS & Linux
========================

1. Unzip the downloaded archive (`prodwok-1.0.0-mac.zip` or `prodwok-1.0.0-linux.zip`).
2. Open Terminal inside the unzipped folder (`prodwok-mac` or `prodwok-linux`).

Option A — Install once as a background service (recommended)
-------------------------------------------------------------
Run once:
  bash install-service.sh

Then open http://127.0.0.1:47291/ in any browser anytime.

Linux service commands:
  sudo systemctl start prodwok      # Start
  sudo systemctl stop prodwok       # Stop
  sudo systemctl restart prodwok    # Restart
  systemctl status prodwok          # Check status
  journalctl -u prodwok -f          # View logs

macOS service commands:
  launchctl kickstart -k gui/$(id -u)/com.prodwok.server                            # Start / restart
  launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.prodwok.server.plist    # Stop
  tail -f ~/Library/Logs/prodwok.log                                                # View logs

Option B — Run directly in Terminal (no service)
------------------------------------------------
  bash start-prodwok.sh

This binds port 47291 (or another free port) and opens prodwok in your default browser.
Keep the Terminal window open while using prodwok; press Ctrl+C to stop.

Data storage
------------
Workspace data is saved locally in:
  ~/Documents/.prodwok/prodwok-data.json
