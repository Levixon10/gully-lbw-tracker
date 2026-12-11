#!/usr/bin/env bash
# Serve the app over HTTPS on your Wi-Fi so a phone can open it (browsers
# only allow the camera on https:// or localhost).
#   bash scripts/serve.sh [port]
# Then on the phone open https://<this-computer's-IP>:<port>/ and accept the
# self-signed certificate warning once.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8443}"
mkdir -p certs
if [ ! -f certs/cert.pem ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
    -keyout certs/key.pem -out certs/cert.pem -subj "/CN=gully-lbw-local" >/dev/null 2>&1
fi
IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "Open https://${IP:-localhost}:${PORT}/ on your phone (same Wi-Fi)."
python3 - "$PORT" <<'PY'
import http.server, ssl, sys
port = int(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
srv = http.server.ThreadingHTTPServer(('0.0.0.0', port), H)
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain('certs/cert.pem', 'certs/key.pem')
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
srv.serve_forever()
PY
