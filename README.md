# prodwok

Offline-first all-in-one productivity workspace (Dashboard, To-Do, Pomodoro, Kanban, Calendar, Habits, Countdowns, Expenses with PDF statements, Daily Journal, Rich Notes, Meeting Notes, Whiteboard, Read Later, and 11 Mini Tools).

All data stays locally on your device (`~/Documents/.prodwok/prodwok-data.json` or IndexedDB) with zero accounts or cloud tracking.

---

## Install & Run

### Windows
- Download from the **Microsoft Store** (search `prodwok`) or download `prodwok-setup.exe`.

### macOS (`prodwok-*-mac.zip`)
1. Download `prodwok-1.0.0-mac.zip` from **Releases** and unzip it:
   ```bash
   unzip prodwok-1.0.0-mac.zip
   cd prodwok-mac
   ```
2. **Option A — Run once as a background service (recommended):**
   ```bash
   bash install-service.sh
   ```
   Open **http://127.0.0.1:47291/** in Safari/Chrome anytime (auto-starts on login).
   ```bash
   # Start / restart
   launchctl kickstart -k gui/$(id -u)/com.prodwok.server

   # Stop
   launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.prodwok.server.plist

   # Logs
   tail -f ~/Library/Logs/prodwok.log
   ```
3. **Option B — Run directly in Terminal (no background service):**
   ```bash
   bash start-prodwok.sh
   ```
   Picks port `47291` (or next free port) and opens your default browser automatically. Press `Ctrl+C` to stop.

### Linux (`prodwok-*-linux.zip`)
1. Download `prodwok-1.0.0-linux.zip` from **Releases** and unzip it:
   ```bash
   unzip prodwok-1.0.0-linux.zip
   cd prodwok-linux
   ```
2. **Option A — Install once as a `systemd` service (recommended):**
   ```bash
   bash install-service.sh
   ```
   Open **http://127.0.0.1:47291/** in your browser anytime (auto-starts on boot).
   ```bash
   sudo systemctl start prodwok      # Start
   sudo systemctl stop prodwok       # Stop
   sudo systemctl restart prodwok    # Restart
   systemctl status prodwok          # Status
   journalctl -u prodwok -f          # Logs
   ```
3. **Option B — Run directly in Terminal (no `systemd` service):**
   ```bash
   bash start-prodwok.sh
   ```
   Picks port `47291` (or next free port) and opens your default browser via `xdg-open`. Press `Ctrl+C` to stop.

---

## Development

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build dist/
npm test         # Run Vitest suite
```
