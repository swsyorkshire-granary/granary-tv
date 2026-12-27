#!/usr/bin/env python3
"""Granary bridge – lets the Granary TV website talk to TVHeadend on this laptop.

Granary is a secure (https) website, and browsers won't let a secure page use a plain local address such as
http://192.168.1.90:9981. This small server sits in front of TVHeadend and:
  * answers on https (with a real certificate for <name>.duckdns.org, which points at this laptop),
  * only accepts devices on the home network,
  * signs in to TVHeadend for Granary (the password stays on this laptop),
  * passes on only the TVHeadend calls Granary needs (channels, recordings, series links, recorded files),
  * turns recordings into HLS on request for the iPad, which can't play TVHeadend's own .ts files.

Settings: ~/.config/granary-bridge/config.json (written by install.sh). Standard library only, plus ffmpeg.
"""
import ipaddress, json, os, re, shutil, signal, ssl, subprocess, sys, threading, time
import urllib.error, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = '1.1.0'
CONF_DIR = os.path.expanduser(os.environ.get('GRANARY_BRIDGE_CONF', '~/.config/granary-bridge'))
cfg = json.load(open(os.path.join(CONF_DIR, 'config.json')))
TVH = cfg.get('tvh', 'http://127.0.0.1:9981').rstrip('/')
PORT = int(cfg.get('port', 8443))
ORIGINS = set(cfg.get('origins', ['https://swsyorkshire-granary.github.io']))
HLS_ROOT = cfg.get('hls_dir', '/tmp/granary-hls')
CERT = cfg.get('cert', os.path.join(CONF_DIR, 'cert.pem'))
KEY = cfg.get('key', os.path.join(CONF_DIR, 'key.pem'))
MAX_JOBS = int(cfg.get('max_hls_jobs', 3))

# Only what Granary uses (see site/js/recorder.js).
API_ALLOW = re.compile(r'^/api/(channel/grid|dvr/entry/(grid|grid_upcoming|grid_finished|create|remove|load)|'
                       r'dvr/autorec/(grid|create)|idnode/(save|delete|load)|serverinfo)$')

pm = urllib.request.HTTPPasswordMgrWithDefaultRealm()
pm.add_password(None, TVH, cfg.get('tvh_user', ''), cfg.get('tvh_pass', ''))
opener = urllib.request.build_opener(urllib.request.HTTPDigestAuthHandler(pm), urllib.request.HTTPBasicAuthHandler(pm))


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def tvh_json(path, params=None):
    data = urllib.parse.urlencode(params).encode() if params else None
    with opener.open(urllib.request.Request(TVH + path, data=data), timeout=20) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))


def dvr_entry(uuid):
    for e in tvh_json('/api/dvr/entry/grid', {'limit': 9999}).get('entries', []):
        if e.get('uuid') == uuid:
            return e
    return None


# ── HLS for the iPad: ffmpeg repackages a recording (copying H.264, converting SD's MPEG-2) ──
jobs, jobs_lock = {}, threading.Lock()


def video_codec(path):
    try:
        out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name',
                              '-of', 'csv=p=0', path], capture_output=True, text=True, timeout=30).stdout.strip()
        return out.splitlines()[0] if out else ''
    except Exception:
        return ''


def start_hls(uuid):
    d = os.path.join(HLS_ROOT, uuid)
    with jobs_lock:
        j = jobs.get(uuid)
        if j and (j['proc'].poll() is None or j.get('done')):
            j['used'] = time.time()
            return d
        e = dvr_entry(uuid)
        if not e or not e.get('filename') or not os.path.exists(e['filename']):
            raise FileNotFoundError('recording file not found')
        live = (e.get('sched_status') or e.get('status') or '').lower().startswith('recording')
        running = [k for k, v in jobs.items() if v['proc'].poll() is None]
        while len(running) >= MAX_JOBS:   # keep the laptop from doing too much at once
            old = min(running, key=lambda k: jobs[k]['used']); stop_job(old); running.remove(old)
        shutil.rmtree(d, ignore_errors=True); os.makedirs(d, exist_ok=True)
        vcodec = video_codec(e['filename'])
        v = ['-c:v', 'copy'] if vcodec == 'h264' else ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-vf', 'yadif']
        cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin']
        if live:
            cmd += ['-follow', '1', '-rw_timeout', '120000000']   # keep reading as TVHeadend adds to the file; finish 2 min after it stops growing
        cmd += ['-i', 'file:' + e['filename'], '-map', '0:v:0', '-map', '0:a:0', *v, '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
                '-sn', '-dn', '-f', 'hls', '-hls_time', '6', '-hls_list_size', '0', '-hls_playlist_type', 'event',
                '-hls_segment_filename', os.path.join(d, 's%05d.ts'), os.path.join(d, 'index.m3u8')]
        proc = subprocess.Popen(cmd)
        jobs[uuid] = {'proc': proc, 'live': live, 'file': e['filename'], 'used': time.time(), 'done': False}
        log('hls start', uuid, vcodec or '?', 'live' if live else 'finished')
        return d


def stop_job(uuid):
    j = jobs.get(uuid)
    if j and j['proc'].poll() is None:
        j['proc'].send_signal(signal.SIGINT)   # ffmpeg finishes the playlist cleanly
        try: j['proc'].wait(10)
        except Exception: j['proc'].kill()


def housekeeping():
    while True:
        time.sleep(30)
        try:
            with jobs_lock:
                for uuid, j in list(jobs.items()):
                    if j['proc'].poll() is not None:
                        j['done'] = True
                    elif j['live']:   # a recording that has now finished: let ffmpeg reach the end, then stop it
                        e = dvr_entry(uuid)
                        st = ((e or {}).get('sched_status') or '').lower()
                        if not st.startswith('recording'):
                            size = os.path.getsize(j['file']) if os.path.exists(j['file']) else 0
                            if j.get('size') == size: stop_job(uuid); j['done'] = True
                            j['size'] = size
                    if time.time() - j['used'] > 6 * 3600:   # tidy up after 6 hours unused
                        stop_job(uuid); shutil.rmtree(os.path.join(HLS_ROOT, uuid), ignore_errors=True); del jobs[uuid]
        except Exception as ex:
            log('housekeeping', ex)


# The home's own public address: when a device in the house uses the duckdns name, the BT hub loops the
# connection back in and it arrives looking as if it came from that address. Nobody outside can appear as it.
_home = {'ip': None, 'at': 0}


def home_ip():
    if time.time() - _home['at'] > 300:
        _home['at'] = time.time()
        try:
            with urllib.request.urlopen('https://api.ipify.org', timeout=5) as r:
                _home['ip'] = r.read().decode().strip()
        except Exception:
            try:
                import socket; _home['ip'] = socket.gethostbyname(cfg.get('host', '')) if cfg.get('host') else _home['ip']
            except Exception: pass
    return _home['ip']


def private(ip):
    try:
        a = ipaddress.ip_address(ip.split('%')[0])
        if a.version == 6 and a.ipv4_mapped: a = a.ipv4_mapped
        if a.is_private or a.is_loopback or a.is_link_local: return True
        return str(a) == home_ip()
    except ValueError:
        return False


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'GranaryBridge/' + VERSION

    def setup(self):
        self.request.settimeout(30)
        try:
            self.request.do_handshake()
        except Exception:
            self.request.close(); raise
        self.request.settimeout(None)
        super().setup()

    def log_message(self, fmt, *a):
        if not re.search(r'" (200|206|204|304) ', fmt % a): log(self.client_address[0], fmt % a)

    # CORS: only the Granary site may use the bridge from a browser.
    def cors(self):
        o = self.headers.get('Origin')
        if o in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', o)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges')

    def refuse(self, code, msg):
        body = json.dumps({'error': msg}).encode()
        self.send_response(code); self.cors()
        self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body)))
        self.end_headers(); self.wfile.write(body)

    def allowed(self):
        if not private(self.client_address[0]):
            self.refuse(403, 'home network only'); return False
        o = self.headers.get('Origin')
        if o and o not in ORIGINS:   # stops other websites using the bridge through your browser
            self.refuse(403, 'not allowed from ' + o); return False
        return True

    def do_OPTIONS(self):
        if not private(self.client_address[0]): return self.refuse(403, 'home network only')
        self.send_response(204); self.cors()
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Range')
        if self.headers.get('Access-Control-Request-Private-Network'):
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Access-Control-Max-Age', '600'); self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self): self.route()
    def do_HEAD(self): self.route()
    def do_POST(self): self.route()

    def route(self):
        if not self.allowed(): return
        path = urllib.parse.urlsplit(self.path).path
        try:
            if path == '/granary/ping':
                ok = True
                try: tvh_json('/api/serverinfo')
                except Exception: ok = False
                body = json.dumps({'ok': True, 'bridge': VERSION, 'tvheadend': ok}).encode()
                self.send_response(200); self.cors()
                self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body)))
                self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)
            elif path.startswith('/granary/hls/'):
                self.hls(path)
            elif API_ALLOW.match(path) or re.match(r'^/dvrfile/[0-9a-f]{32}$', path):
                self.proxy()
            else:
                self.refuse(404, 'not found')
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as ex:
            log('error', path, repr(ex))
            try: self.refuse(502, str(ex))
            except Exception: pass

    def proxy(self):
        n = int(self.headers.get('Content-Length') or 0)
        data = self.rfile.read(n) if n else (b'' if self.command == 'POST' else None)
        req = urllib.request.Request(TVH + self.path, data=data, method=self.command if self.command != 'HEAD' else 'GET')
        for h in ('Range', 'Content-Type'):
            if self.headers.get(h): req.add_header(h, self.headers[h])
        try:
            r = opener.open(req, timeout=60)
        except urllib.error.HTTPError as ex:
            r = ex
        with r:
            self.send_response(r.status if hasattr(r, 'status') else r.code); self.cors()
            length = r.headers.get('Content-Length')
            for h in ('Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'Content-Disposition'):
                if r.headers.get(h): self.send_header(h, r.headers[h])
            if not length: self.send_header('Connection', 'close'); self.close_connection = True
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            if self.command == 'HEAD': return
            while True:
                chunk = r.read(256 * 1024)
                if not chunk: break
                self.wfile.write(chunk)

    def hls(self, path):
        m = re.match(r'^/granary/hls/([0-9a-f]{32})/(index\.m3u8|s\d{5}\.ts)$', path)
        if not m: return self.refuse(404, 'not found')
        uuid, name = m.groups()
        d = start_hls(uuid) if name == 'index.m3u8' else os.path.join(HLS_ROOT, uuid)
        f = os.path.join(d, name)
        if name == 'index.m3u8':   # wait for the first pieces
            for _ in range(60):
                if os.path.exists(f) and '.ts' in open(f).read(): break
                j = jobs.get(uuid)
                if j and j['proc'].poll() not in (None, 0): return self.refuse(500, 'could not prepare this recording')
                time.sleep(0.5)
        if not os.path.exists(f): return self.refuse(404, 'not ready')
        if uuid in jobs: jobs[uuid]['used'] = time.time()
        body = open(f, 'rb').read()
        self.send_response(200); self.cors()
        self.send_header('Content-Type', 'application/vnd.apple.mpegurl' if name.endswith('m3u8') else 'video/mp2t')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-cache' if name.endswith('m3u8') else 'max-age=86400')
        self.end_headers()
        if self.command != 'HEAD': self.wfile.write(body)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    os.makedirs(HLS_ROOT, exist_ok=True)
    srv = Server(('0.0.0.0', PORT), Handler)
    if os.path.exists(CERT) and os.path.exists(KEY):
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(CERT, KEY)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
        log('Granary bridge', VERSION, 'on https port', PORT)
    else:
        log('No certificate yet – NOT serving (run install.sh)'); sys.exit(1)
    threading.Thread(target=housekeeping, daemon=True).start()
    srv.serve_forever()


if __name__ == '__main__':
    main()
