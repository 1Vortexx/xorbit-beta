#!/usr/bin/env python3
"""Local dev server for Long Haul.

`python3 -m http.server` keeps a listen queue of only 5 connections; the game loads well over a hundred ES modules
at once, so the rest are reset (net::ERR_CONNECTION_RESET on random scripts and the game fails to start). This one
queues hundreds, answers byte ranges (so audio can stream and seek) and tells the browser not to cache, so edits
show up on reload.

    python3 tools/serve.py [port] [root] [--radio-library PATH]
    then open http://127.0.0.1:8774/longhaul/
"""
import argparse
import io
import json
import os
import re
import secrets
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote


IMPORT_MAP = re.compile(r'(<script type="importmap">)(.*?)(</script>)', re.DOTALL)
RADIO_PATH = "/longhaul/radio-library/"
RADIO_FORMATS = {".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".flac": "audio/flac",
                 ".aac": "audio/aac", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".opus": "audio/ogg"}


class RadioLibrary:
    def __init__(self, folder):
        self.name = folder.name
        self.files = {}
        tracks = []
        for source in sorted(folder.rglob("*")):
            if source.suffix.lower() not in RADIO_FORMATS or not source.is_file():
                continue
            resolved = source.resolve()
            if not resolved.is_relative_to(folder):
                continue
            track_id = f"{secrets.token_urlsafe(12)}/{source.name}"
            self.files[track_id] = resolved
            artist, marker, title = source.stem.partition(" - ")
            tracks.append({"file": quote(track_id, safe="/"), "title": (title if marker else artist).strip(),
                           "artist": artist.strip() if marker else ""})
        self.manifest = json.dumps({"name": self.name, "tracks": tracks}).encode("utf-8")


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"          # keep-alive: far fewer connections than one per file

    def __init__(self, *args, radio=None, **kwargs):
        self.radio = radio
        super().__init__(*args, **kwargs)

    def end_headers(self):
        path = self.path.partition("?")[0]
        private = path.startswith(RADIO_PATH)
        self.send_header("Cache-Control", "no-store" if private or path.endswith((".js", ".html", "/")) else "no-cache")
        if private:
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def send_head(self):
        # One-time account links (longhaul/account/<kind>-<code>) are all the account page
        bare = self.path.split("?", 1)[0].split("#", 1)[0]
        if bare.startswith(RADIO_PATH):
            return self.send_radio(bare[len(RADIO_PATH):])
        if bare in ("/longhaul/", "/longhaul/index.html"):
            index = Path(self.translate_path("/longhaul/index.html"))
            if index.is_file():
                markup = index.read_text(encoding="utf-8")
                if IMPORT_MAP.search(markup):
                    payload = IMPORT_MAP.sub(lambda match: self.revisioned_map(match, index.parent), markup, count=1).encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(payload)))
                    self.end_headers()
                    return io.BytesIO(payload)
        m = re.match(r"^(.*/account)/[A-Za-z0-9_-]+/?$", bare)
        if m and not os.path.exists(self.translate_path(bare)):
            self.path = m.group(1) + "/index.html"
        rng = self.headers.get("Range")
        path = self.translate_path(self.path)
        if not rng or os.path.isdir(path) or not os.path.isfile(path):
            return super().send_head()
        if not re.fullmatch(r"bytes=(?:\d+-\d*|-\d+)", rng.strip()):
            return super().send_head()
        return self.send_range(path, self.guess_type(path))

    def send_radio(self, key):
        host = self.headers.get("Host", "").split(":", 1)[0]
        site = self.headers.get("Sec-Fetch-Site")
        if host not in ("127.0.0.1", "localhost") or site not in (None, "same-origin", "none"):
            self.send_error(403)
            return None
        if not self.radio:
            self.send_error(404)
            return None
        if key == "manifest.json":
            payload = self.radio.manifest
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            return io.BytesIO(payload)
        source = self.radio.files.get(unquote(key))
        if not source or not source.is_file() or source.resolve() != source:
            self.send_error(404)
            return None
        return self.send_range(source, RADIO_FORMATS[source.suffix.lower()], whole_file=True)

    def send_range(self, path, content_type, whole_file=False):
        rng = self.headers.get("Range", "")
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
        if not m or (m.group(1) == "" and m.group(2) == ""):
            if not whole_file:
                return None
            try:
                f = open(path, "rb")
            except FileNotFoundError:
                self.send_error(404)
                return None
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(os.fstat(f.fileno()).st_size))
            self.end_headers()
            return f
        try:
            f = open(path, "rb")
        except FileNotFoundError:
            self.send_error(404)
            return None
        size = os.fstat(f.fileno()).st_size
        if m.group(1) == "":                 # last N bytes
            start, end = max(0, size - int(m.group(2))), size - 1
        else:
            start = int(m.group(1))
            end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
        if start >= size or start > end:
            f.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        self._range_left = end - start + 1
        return f

    @staticmethod
    def revisioned_map(match, root):
        # The browser can still use previously cached imports even after a soft reload.
        # Give each source file one canonical URL that changes when the file changes.
        mapping = json.loads(match[2])
        imports = mapping["imports"]
        for source in sorted((root / "js").rglob("*.js")):
            url = "./" + source.relative_to(root).as_posix()
            try:
                revision = source.stat().st_mtime_ns
            except FileNotFoundError:
                continue
            imports[url] = f"{url}?dev={revision:x}"
        return match[1] + json.dumps(mapping, separators=(",", ":")) + match[3]

    def copyfile(self, source, outputfile):
        left = getattr(self, "_range_left", None)
        if left is None:
            return super().copyfile(source, outputfile)
        self._range_left = None
        while left > 0:
            chunk = source.read(min(65536, left))
            if not chunk:
                break
            outputfile.write(chunk)
            left -= len(chunk)

    def log_message(self, fmt, *args):     # quiet: only report problems
        if args and str(args[1])[:1] in "45":
            super().log_message(fmt, *args)


class Server(ThreadingHTTPServer):
    request_queue_size = 512
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", nargs="?", type=int, default=8774)
    parser.add_argument("root", nargs="?", default=Path(__file__).resolve().parents[2])
    parser.add_argument("--radio-library", type=Path)
    args = parser.parse_args()
    radio = None
    if args.radio_library:
        folder = args.radio_library.expanduser().resolve()
        if not folder.is_dir():
            parser.error("--radio-library must be an existing directory")
        radio = RadioLibrary(folder)
        print(f"Local radio: {radio.name} ({len(radio.files)} tracks)")
    with Server(("127.0.0.1", args.port), partial(Handler, directory=args.root, radio=radio)) as httpd:
        print(f"Serving {args.root} at http://127.0.0.1:{args.port}/longhaul/")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
