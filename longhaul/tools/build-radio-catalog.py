#!/usr/bin/env python3
"""Make the hosted radio catalog without copying the audio into the game."""
import argparse
import json
from pathlib import Path
from urllib.parse import quote

AUDIO_EXTENSIONS = {".aac", ".flac", ".m4a", ".mp3", ".oga", ".ogg", ".opus", ".wav"}


def build_catalog(folder):
    tracks = []
    for source in sorted(folder.rglob("*")):
        if source.suffix.lower() not in AUDIO_EXTENSIONS or not source.is_file():
            continue
        if not source.resolve().is_relative_to(folder):
            continue
        artist, separator, title = source.stem.partition(" - ")
        key = "tracks/" + source.relative_to(folder).as_posix()
        tracks.append({"file": quote(key, safe="/"), "title": (title if separator else artist).strip(),
                       "artist": artist.strip() if separator else ""})
    return {"name": folder.name, "tracks": tracks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    folder = args.folder.expanduser().resolve()
    if not folder.is_dir():
        parser.error("folder must be an existing directory")
    data = build_catalog(folder)
    if not data["tracks"]:
        parser.error("folder contains no supported audio files")
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Prepared {len(data['tracks'])} tracks for streaming")


if __name__ == "__main__":
    main()
