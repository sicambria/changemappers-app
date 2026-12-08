# Local music files (`public/music/`)

Audio files dropped into this directory are served statically by Next.js at the
URL path `/music/<filename>` (e.g. `public/music/ambient.mp3` → `/music/ambient.mp3`).

## How to add a local radio station

1. Copy a **royalty-free / properly licensed** audio file into this directory.
   Suggested formats: `.mp3` or `.ogg` (broad browser support for `<audio>`).
2. In the admin UI (**Admin → Radio Stations → Add Station**):
   - Set **Source kind** to **Local file**.
   - Set the **URL** to the root-relative path, e.g. `/music/ambient.mp3`.
   - Optionally fill in **Attribution / credit** with the license/source line.
3. Activate the station. The bottom-bar player will play it via a plain
   `<audio src="/music/...">` element — no streaming server required.

## Licensing

**Only add audio you have the right to distribute.** This is a static, public
directory served to every visitor. Do not commit copyrighted material. Prefer
public-domain (CC0) or Creative-Commons sources and record the attribution on
the station record.

## Notes

- This is intentionally a **static drop-in directory, not an upload pipeline** —
  operators add files by deploying them with the app, not through a web form.
- The seed registers an `Example Local` station pointing at `/music/example.mp3`.
  That file does not ship (no fabricated audio); drop your own file at that path
  or edit the station's URL to a file you have added here.
- Files here are committed to git unless otherwise ignored, so keep them small.
