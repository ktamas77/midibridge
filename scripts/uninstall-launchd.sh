#!/usr/bin/env bash
# Uninstalls the midibridge LaunchAgent (does not delete config or logs).

set -euo pipefail

LABEL="com.ktamas77.midibridge"
PLIST_PATH="${HOME}/Library/LaunchAgents/${LABEL}.plist"
DOMAIN="gui/$(id -u)"

if launchctl print "${DOMAIN}/${LABEL}" >/dev/null 2>&1; then
  launchctl bootout "${DOMAIN}/${LABEL}" || true
fi

if [ -f "${PLIST_PATH}" ]; then
  rm -f "${PLIST_PATH}"
  echo "→ Removed ${PLIST_PATH}"
fi

echo "✅ midibridge launchd service uninstalled."
echo "   Config and logs were preserved."
