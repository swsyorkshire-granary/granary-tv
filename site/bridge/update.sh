#!/usr/bin/env bash
# Granary bridge – update to the latest version (keeps your settings)
set -e
curl -fsSL "https://swsyorkshire-granary.github.io/granary-tv/bridge/granary-bridge.py?t=$(date +%s)" | sudo tee /opt/granary-bridge/granary-bridge.py >/dev/null
sudo systemctl restart granary-bridge
sleep 2
systemctl is-active granary-bridge && echo "✓ Granary bridge updated"
