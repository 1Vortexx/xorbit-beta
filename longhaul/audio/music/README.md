# Long Haul soundtrack

The title screen plays three tracks by Jaobi and four from Pixabay (FoggySunrise, MoodMode, Roman Sol and Siarhei Korbut) in shuffled order, and once in a while (1 in 50) a track by Michael Lester instead.

## Hosted radio

Build a catalog from the music folder. This writes JSON and leaves audio files in place.

```sh
python3 tools/build-radio-catalog.py /path/to/music /tmp/radio-manifest.json
```

Serve that JSON as `manifest.json` on the radio host. Under `tracks/`, keep the same filenames and folder layout as the source library. Serve audio with the correct MIME type and support byte ranges for seeking. If the radio host differs from the game host, allow the game's origin in the catalog's CORS policy.

Set `radioStream` in the game's `audio/music/manifest.json` to the hosted catalog URL.

```json
"radioStream": { "catalog": "https://radio.example.com/manifest.json" }
```

The game requests the catalog once and opens a track only when it plays. The hosted radio works in the browser and in the Electron app that loads the hosted game. The local development station is available if the hosted station is down.

## Personal radio

Open **Radio** from the pause menu and select **Choose music folder**. The game plays compatible files directly during the current session. Use **Y** to toggle the radio in the vehicle and **N** to skip tracks.

For local development, the loopback server can load a folder as soon as the game opens. Run this from the Long Haul folder.

```sh
python3 tools/serve.py 8080 --radio-library "$HOME/Documents/Music/Mixes"
```

The development server indexes the library at launch and streams each requested track from its existing location. Restart the server to pick up changes to the folder.

## Adding tracks

1. Copy your audio files into this folder (`longhaul/audio/music/`). Subfolders are fine.
   Supported: `.mp3`, `.ogg`, `.opus`, `.m4a`, `.aac`, `.wav`, `.flac` (whatever the player's browser can decode –
   `.mp3` and `.m4a` work everywhere).
2. List them in `manifest.json`:

```json
{
  "menu": [
    { "file": "menu-theme.mp3", "title": "Dust and Daylight", "artist": "Your Name", "license": "Used with permission" }
  ],
  "radio": [
    { "file": "radio/track-01.mp3", "title": "Mile 40", "artist": "Your Name", "license": "CC BY 4.0" },
    { "file": "radio/track-02.mp3", "title": "Heat Shimmer", "artist": "Your Name" }
  ],
  "options": { "menuOrder": "sequence", "radioOrder": "shuffle", "loop": true }
}
```

- `menu` plays on the title screen and menus. `radio` plays while you sit in a vehicle with the ignition on and the
  radio switched on.
- `title`, `artist` and `license` are optional. They appear in the now-playing line and on the Credits screen.
- `chance` (optional, between 0 and 1) makes a track rare: it is left out of the normal order, and each time a new
  track starts it is picked with that probability instead. `"chance": 0.02` is 1 in 50.
- `cues` (optional) holds named one-shot tracks that story scenes start themselves. They play once over whatever
  else would be playing, then hand back. `cues.opening` plays over the prologue's opening cinematic.
- `menuOrder` / `radioOrder`: `"sequence"` or `"shuffle"`. Shuffle deals every track once before reshuffling, a new order on every page load, and keeps the last few tracks heard away from the start of the next round. `loop: false` stops a single-track list after one play.
- Manifest entries use paths relative to the soundtrack folder. Personal radio files are loaded separately from the manifest.

No game code needs to change. A file that is missing or cannot be decoded is skipped, and the reason is listed under
Settings › Audio.
