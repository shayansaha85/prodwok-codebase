prodwok for macOS & Linux
========================

Option A — Install as a background service (run once):
  1. Unzip this folder anywhere.
  2. Open Terminal in this folder and run:

     bash install-service.sh

  Then open http://127.0.0.1:47291/ in your browser anytime.
  - Linux: sudo systemctl start|stop|restart|status prodwok
  - macOS: starts automatically on login via LaunchAgents

Option B — Run directly without installing a service:
  bash start-prodwok.sh

Your workspace data is saved locally in Documents/.prodwok/prodwok-data.json.
