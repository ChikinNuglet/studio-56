#!/usr/bin/env python3
"""server.py: the Studio 56 one box page, on this computer only.

    python3 onebox/server.py        -> http://127.0.0.1:8756/   (BOX_PORT=<port> for another port; Ctrl-C stops it)

Python standard library only, 127.0.0.1 only, works offline. Serves the page (index.html, box.js, box.css), three.js from lib/vendor/,
book pages and stills from lib/ (/file?p=...), and /api/build?q=<text> (build.py). Nothing is written anywhere."""
import json, os, sys, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402

ROOT = build.ROOT
VENDOR = os.path.join(ROOT, "lib/vendor")
FIXED = {
    "/vendor/three.module.js": (os.path.join(VENDOR, "three.module.js"), "text/javascript"),
    "/vendor/three.core.js": (os.path.join(VENDOR, "three.core.js"), "text/javascript"),
}
FILE_OK, FILE_EXACT, FILE_TYPES = build.chain.FILE_OK, build.chain.FILE_EXACT, build.chain.FILE_TYPES   # one allow-list, in chain.py
STATIC_OK = {".html", ".js", ".css", ".json", ".png", ".svg", ".md", ".txt"}
HIDDEN = {"server.py", "build.py", "words.py", "shelf.py"}
PORT = int(os.environ.get("BOX_PORT", "8756"))
ALLOWED_HOSTS = {"127.0.0.1:%d" % PORT, "localhost:%d" % PORT}
PIPE_LOCK = threading.Lock()   # one /api/build at a time


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=HERE, **k)

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s\n" % (fmt % args))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _file(self, path, ctype):
        try:
            with open(path, "rb") as fh:
                data = fh.read()
        except OSError:
            return self._send(404, b"not found", "text/plain")
        self._send(200, data, ctype)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        host = (self.headers.get("Host") or "").lower()
        if host not in ALLOWED_HOSTS:   # a page on another site can't make this computer run lookups
            return self._send(403, b"forbidden: this box only answers 127.0.0.1:%d / localhost:%d" % (PORT, PORT), "text/plain")
        u = urlparse(self.path)
        p = u.path
        if p == "/api/build":
            q = (parse_qs(u.query).get("q") or [""])[0]
            try:
                with PIPE_LOCK:
                    d = build.build(q)
                code = 200
            except Exception as e:  # said plainly, never a stand-in answer
                d = {"q": q, "error": "the box broke on this word: %r" % (e,),
                     "builder": {"kind": "none"}, "build": {"ok": False, "error": repr(e)}, "notes": ["server error, nothing built"]}
                code = 500
            return self._send(code, json.dumps(d).encode("utf-8"), "application/json; charset=utf-8")
        if p == "/file":   # round 3: pictures and book pages the receipt links to, from a short allow-list only (read only)
            rp = os.path.normpath((parse_qs(u.query).get("p") or [""])[0].split("#")[0])
            ok = (not rp.startswith("..") and not os.path.isabs(rp) and os.path.splitext(rp)[1] in FILE_TYPES
                  and (any(rp.startswith(pre) for pre in FILE_OK) or rp in FILE_EXACT))
            if not ok:
                return self._send(404, b"not found", "text/plain")
            return self._file(os.path.join(ROOT, rp), FILE_TYPES[os.path.splitext(rp)[1]])
        if p in FIXED:
            return self._file(*FIXED[p])
        if p in ("/", ""):
            p = "/index.html"
        name = p.lstrip("/")
        full = os.path.normpath(os.path.join(HERE, name))
        if (not full.startswith(HERE + os.sep) or "/" in name or name in HIDDEN or name.startswith(".")
                or os.path.splitext(name)[1] not in STATIC_OK):
            return self._send(404, b"not found", "text/plain")
        ctype = {".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".html": "text/html; charset=utf-8",
                 ".png": "image/png", ".svg": "image/svg+xml"}.get(os.path.splitext(name)[1], "text/plain; charset=utf-8")
        return self._file(full, ctype)


def main():
    port = PORT
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print("http://127.0.0.1:%d/" % port, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
