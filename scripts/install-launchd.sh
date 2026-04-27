#!/usr/bin/env bash
# Installs midibridge as a per-user launchd LaunchAgent on macOS.
#
# Result:
#   - Plist at  ~/Library/LaunchAgents/com.ktamas77.midibridge.plist
#   - Logs at   ~/Library/Logs/midibridge/{out,err}.log
#   - Config at ~/.midibridge/config.yaml  (created from example if missing)
#   - Loaded with `launchctl bootstrap gui/$UID`

set -euo pipefail

LABEL="com.ktamas77.midibridge"
PLIST_NAME="${LABEL}.plist"
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
REPO_DIR="$( cd "${SCRIPT_DIR}/.." && pwd )"

NODE_BIN="$( command -v node || true )"
if [ -z "${NODE_BIN}" ]; then
  echo "❌ node not found in PATH. Install Node.js first (e.g. brew install node)."
  exit 1
fi

CLI_BIN="${REPO_DIR}/src/cli.js"
if [ ! -f "${CLI_BIN}" ]; then
  echo "❌ ${CLI_BIN} not found"
  exit 1
fi

CONFIG_DIR="${HOME}/.midibridge"
CONFIG_FILE="${CONFIG_DIR}/config.yaml"
EXAMPLE_FILE="${REPO_DIR}/examples/config.example.yaml"
LOG_DIR="${HOME}/Library/Logs/midibridge"
PLIST_DIR="${HOME}/Library/LaunchAgents"
PLIST_PATH="${PLIST_DIR}/${PLIST_NAME}"
TEMPLATE="${REPO_DIR}/launchd/${PLIST_NAME}.template"

mkdir -p "${CONFIG_DIR}" "${LOG_DIR}" "${PLIST_DIR}"

if [ ! -f "${CONFIG_FILE}" ]; then
  cp "${EXAMPLE_FILE}" "${CONFIG_FILE}"
  echo "→ Created starter config at ${CONFIG_FILE}"
fi

# Install dependencies if needed
if [ ! -d "${REPO_DIR}/node_modules" ]; then
  echo "→ Installing npm dependencies…"
  ( cd "${REPO_DIR}" && npm install --silent --no-audit --no-fund )
fi

# Render template
sed -e "s|__NODE__|${NODE_BIN}|g" \
    -e "s|__BIN__|${CLI_BIN}|g" \
    -e "s|__CONFIG__|${CONFIG_FILE}|g" \
    -e "s|__WORKDIR__|${REPO_DIR}|g" \
    -e "s|__LOGDIR__|${LOG_DIR}|g" \
    "${TEMPLATE}" > "${PLIST_PATH}"

# Bootstrap (replace if already loaded)
DOMAIN="gui/$(id -u)"
if launchctl print "${DOMAIN}/${LABEL}" >/dev/null 2>&1; then
  echo "→ Bootout existing service…"
  launchctl bootout "${DOMAIN}/${LABEL}" || true
fi

launchctl bootstrap "${DOMAIN}" "${PLIST_PATH}"
launchctl enable    "${DOMAIN}/${LABEL}"
launchctl kickstart "${DOMAIN}/${LABEL}"

echo
echo "✅ midibridge launchd service installed."
echo "   Plist:  ${PLIST_PATH}"
echo "   Config: ${CONFIG_FILE}"
echo "   Logs:   ${LOG_DIR}/midibridge.{out,err}.log"
echo "   Status: launchctl print ${DOMAIN}/${LABEL}"
echo "   Stop:   launchctl bootout ${DOMAIN}/${LABEL}"
