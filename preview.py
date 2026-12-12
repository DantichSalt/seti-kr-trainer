"""Локальный предпросмотр. Приватная таблица доступна только в этом экземпляре."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PROFILE = ROOT.parent / "materials" / "context" / "KR3.json"
PAGE = "Seti_KR_trainer.html"
ASSETS = {PAGE, "break.css", "break.js", "stage2-ui.js", "stage2-ui.css",
          "humor-bank-v5.js", "christmas.js", "kr-topology.js"}


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != "127.0.0.1:8765":
            return self.send_error(403)
        name = urlsplit(self.path).path[1:] or PAGE
        if name not in ASSETS:
            return self.send_error(404)
        data = (ROOT / name).read_bytes()
        if name == PAGE and PROFILE.is_file():
            payload = json.dumps(json.loads(PROFILE.read_text(encoding="utf-8"))).replace("<", r"\u003c")
            source = '<script id="kr-data" type="application/json">' + payload + '</script>'
            data = data.replace(b"<body>", b"<body>" + source.encode(), 1)
        self.send_response(200)
        mime = {"html": "text/html", "css": "text/css", "js": "text/javascript"}
        self.send_header("Content-Type", mime[name.split(".")[-1]] + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8765), Preview).serve_forever()
