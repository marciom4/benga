"""Serve o filtro em http://localhost:8000 (só neste computador)."""
import os
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORTA = 8000


class Handler(SimpleHTTPRequestHandler):
    # Explícito porque o registro do Windows às vezes diz que .js é texto puro
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".wasm": "application/wasm"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    pasta = os.path.dirname(os.path.abspath(__file__))
    url = f"http://localhost:{PORTA}"
    with ThreadingHTTPServer(("127.0.0.1", PORTA), partial(Handler, directory=pasta)) as s:
        print(f"Garfo no ar: {url}  (Ctrl+C pra parar)")
        webbrowser.open(url)
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass
