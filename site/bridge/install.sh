#!/usr/bin/env bash
# Granary bridge – one-off setup on the laptop (inside Ubuntu/WSL, next to TVHeadend).
# Run with:  curl -fsSL https://swsyorkshire-granary.github.io/granary-tv/bridge/install.sh | bash
set -euo pipefail
BASE="https://swsyorkshire-granary.github.io/granary-tv/bridge"
CONF="$HOME/.config/granary-bridge"
say() { printf '\n\033[1;34m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*"; exit 1; }
ask() { local v=''; while [ -z "$v" ]; do read -rp "$1" v </dev/tty; v=$(printf '%s' "$v" | sed 's/\x1b\[20[01]~//g' | tr -d '\r'); done; printf '%s' "$v"; }   # skips blank lines (pasting can add one)
asks() { local v; read -rsp "$1" v </dev/tty; echo >&2; printf '%s' "$v"; }

say "Granary bridge setup"
mkdir -p "$CONF"; chmod 700 "$CONF"

say "Installing what it needs (ffmpeg, cron)…"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg python3 curl cron >/dev/null
sudo systemctl enable --now cron >/dev/null 2>&1 || true

say "TVHeadend sign-in (the admin name and password you chose when installing it)"
while true; do
  TVU=$(ask "TVHeadend username: "); TVP=$(asks "TVHeadend password: ")
  code=$(curl -s -o /dev/null -w '%{http_code}' --digest -u "$TVU:$TVP" "http://127.0.0.1:9981/api/dvr/entry/grid?limit=1" || true)
  [ "$code" = 200 ] && { echo "✓ TVHeadend accepted that"; break; }
  echo "✗ TVHeadend said $code – try again (Ctrl+C to stop)"
done

say "DuckDNS (gives the laptop a name with a proper certificate)"
LANIP=$(ip -4 -o addr show scope global | awk '{print $4}' | cut -d/ -f1 | grep -v '^10\.255\.255\.254$' | grep -E '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' | sort -t. -k1,1nr | head -1)
[ -n "$LANIP" ] || die "Couldn't find this laptop's home network address"
echo "This laptop's home address is $LANIP"
while true; do
  DD=${DD_NAME:-}; [ -n "$DD" ] || DD=$(ask "DuckDNS name (just the part before .duckdns.org): "); DD=$(printf '%s' "$DD" | sed -e 's/\x1b\[20[01]~//g' -e 's/\.duckdns\.org.*//' | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9-')
  TOKEN=${DD_TOKEN:-}; [ -n "$TOKEN" ] || TOKEN=$(ask "DuckDNS token: "); TOKEN=$(echo "$TOKEN" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)   # pasting can add hidden characters
  r=$(curl -s "https://www.duckdns.org/update?domains=$DD&token=$TOKEN" || true)   # public address – the BT hub won't look up home addresses
  [ "$r" = OK ] && { echo "✓ $DD.duckdns.org now points at your home's public address"; break; }
  echo "✗ DuckDNS said '${r:-nothing}' for name '$DD' and token '${TOKEN:-(blank)}' – check them"; DD_NAME=''; DD_TOKEN=''
done
HOST="$DD.duckdns.org"

# Keep DuckDNS pointing at the laptop if its address changes
cat > "$CONF/duckdns.sh" <<EOF
#!/bin/sh
IP=\$(ip -4 -o addr show scope global | awk '{print \$4}' | cut -d/ -f1 | grep -v '^10\.255\.255\.254\$' | grep -E '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' | sort -t. -k1,1nr | head -1)
curl -s "https://www.duckdns.org/update?domains=$DD&token=$TOKEN" >/dev/null
EOF
chmod 700 "$CONF/duckdns.sh"
{ crontab -l 2>/dev/null | grep -v granary-bridge/duckdns.sh || true; echo "*/30 * * * * $CONF/duckdns.sh"; } | crontab -

say "Getting a certificate for $HOST (takes a minute or two)…"
if [ ! -x "$HOME/.acme.sh/acme.sh" ]; then
  curl -fsSL https://get.acme.sh | sh -s email="granary@$HOST" >/dev/null
fi
export DuckDNS_Token="$TOKEN"
"$HOME/.acme.sh/acme.sh" --issue --server letsencrypt --dns dns_duckdns --dnssleep 90 -d "$HOST" || \
  [ -f "$HOME/.acme.sh/${HOST}_ecc/fullchain.cer" ] || [ -f "$HOME/.acme.sh/$HOST/fullchain.cer" ] || die "Couldn't get a certificate – try running this again in a few minutes"
"$HOME/.acme.sh/acme.sh" --install-cert -d "$HOST" --key-file "$CONF/key.pem" --fullchain-file "$CONF/cert.pem" --reloadcmd "true" >/dev/null
chmod 600 "$CONF/key.pem"

say "Saving settings"
TVU="$TVU" TVP="$TVP" CONF="$CONF" HOST="$HOST" python3 - <<'PY'
import json, os
p = os.path.join(os.environ['CONF'], 'config.json')
json.dump({'tvh': 'http://127.0.0.1:9981', 'tvh_user': os.environ['TVU'], 'tvh_pass': os.environ['TVP'], 'port': 8443, 'host': os.environ['HOST'],
           'origins': ['https://swsyorkshire-granary.github.io'], 'hls_dir': '/tmp/granary-hls'}, open(p, 'w'), indent=1)
os.chmod(p, 0o600)
PY

say "Installing the bridge"
sudo mkdir -p /opt/granary-bridge
curl -fsSL "$BASE/granary-bridge.py" | sudo tee /opt/granary-bridge/granary-bridge.py >/dev/null
sudo tee /etc/systemd/system/granary-bridge.service >/dev/null <<EOF
[Unit]
Description=Granary bridge (lets Granary TV use TVHeadend)
After=network-online.target tvheadend.service
Wants=network-online.target

[Service]
User=$USER
ExecStart=/usr/bin/python3 /opt/granary-bridge/granary-bridge.py
Restart=always
RestartSec=5
# restart daily so a renewed certificate is picked up
RuntimeMaxSec=1d

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now granary-bridge >/dev/null
sudo systemctl restart granary-bridge
sleep 3

say "Checking"
if out=$(curl -s --max-time 10 "https://$HOST:8443/granary/ping"); then echo "$out"; else echo "(couldn't check from here – try it on the iPad)"; fi

cat <<EOF

────────────────────────────────────────────────────────────
✓ Done. In Granary on the iPad: ⚙ Settings → Home recorder address:

      https://$HOST:8443

  then press Connect. Your other devices will pick it up.
────────────────────────────────────────────────────────────
EOF
