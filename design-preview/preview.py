from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


PREVIEW = Path(__file__).resolve().parent
SNAPSHOT = PREVIEW.parent / "dist" / "data.json"
HOST = "127.0.0.1"
PORT = 3002


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PREVIEW / "site"), **kwargs)

    def translate_path(self, path):
        if urlsplit(path).path == "/data.json":
            return str(SNAPSHOT)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), PreviewHandler) as server:
        print(f"Foreign Flow Lab design preview: http://{HOST}:{PORT}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
