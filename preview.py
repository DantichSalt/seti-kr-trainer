"""Локальный предпросмотр. Приватная таблица доступна только в этом экземпляре."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PROFILE = ROOT.parent / "materials" / "context" / "KR3.json"
PAGE = "Seti_KR_trainer.html"
ASSETS = {PAGE, "break.css", "break.js", "stage2-ui.js", "stage2-ui.css",
          "humor-bank-v5.js", "christmas.js", "flight.js", "portal-bank.js", "kr2.js", "kr-topology.js", "kr-variants.js", "packet-bank.js", "packet-theatre.js", "workspace.js", "kr-paper.js", "study.js", "coach.js"}


def preview_page():
    # Встроенный браузер получает интерфейс и обработчики одним ответом.
    # Читаем только локальные модули из списка, сохраняем порядок скриптов.
    def inline(match):
        name = urlsplit(match.group(1)).path
        if name not in ASSETS or not name.endswith((".js", ".css")):
            raise ValueError(name)
        tag = "script" if name.endswith(".js") else "style"
        content = (ROOT / name).read_text(encoding="utf-8")
        if "</" + tag in content.lower():
            raise ValueError(name)
        return f'<{tag} data-file="{name}">{content}</{tag}>'

    html = (ROOT / PAGE).read_text(encoding="utf-8")
    html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', inline, html)
    for element, path in (("kr-data", PROFILE), ("kr2-photo", PROFILE.with_name("KR2-photo.json"))):
        if not path.is_file():
            continue
        payload = json.dumps(json.loads(path.read_text(encoding="utf-8"))).replace("<", r"\u003c")
        source = f'<script id="{element}" type="application/json">' + payload + '</script>'
        html = html.replace("<body>", "<body>" + source, 1)
    return html.encode("utf-8")


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != "127.0.0.1:8765":
            return self.send_error(403)
        name = urlsplit(self.path).path[1:] or PAGE
        if name not in ASSETS:
            return self.send_error(404)
        try:
            data = preview_page() if name == PAGE else (ROOT / name).read_bytes()
        except (OSError, ValueError) as error:
            self.log_error("%s", error)
            return self.send_error(503, "Preview files unavailable")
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
