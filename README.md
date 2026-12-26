# Splicenote

A single-movie review and trim editor for Apple silicon. Open a movie, mark the section you want, attach notes to source frames and export a new MP4. The application runs locally. It makes no model calls and needs no account.

## Build and run

Use macOS 15 or later on Apple silicon, Xcode with the macOS SDK, and [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) on PATH. Run these commands from this directory. To use a private compiler without installing it globally, extract the complete release next to its standard library.

```sh
mkdir -p .build/compiler
curl -fL https://github.com/anomalyco/blood/releases/download/v0.0.23/blood-0.0.23-macos-arm64.tar.gz -o .build/blood.tar.gz
echo 'f211878a859e2c230a952092a10b07979783afc18d68ab321f4ea927c3e34355  .build/blood.tar.gz' | shasum -a 256 -c - && tar xzf .build/blood.tar.gz -C .build/compiler
export PATH="$PWD/.build/compiler:$PATH"
./build.sh
open .build/Splicenote.app
```

To install and launch a local copy, quit any running copy and run `./build.sh install`. This updates `~/Applications/Splicenote.app`. The bundle is ad hoc signed for local use. It contains the statically linked Blood editor and uses system media frameworks. No compiler or FFmpeg installation is required for playback or export.

## Review a shot

- Open a local movie with **⌘O** or drop it onto the window. Start with an H.264 MP4 or MOV.
- Click or drag across the strip to seek. **← / →** step by a nominal frame. **Space** plays or pauses the selected range. Starting outside the range returns to its in point.
- Drag either lavender handle, or use **I / O** (also **Q / W**) to set in and out. Out is exclusive. Reset restores the full movie.
- Press **M**, type a comment, then **⌘Return** or **Add note**. Click a marker or a card’s time to revisit it. A note outside the selection remains attached to the source and is labeled Trimmed. Resolve, reopen or delete notes from their cards.
- **T3 draft** opens editable text for one note with the source filename, approximate frame, exact tick, trim bounds and review request. **Copy draft** writes only the displayed text to the clipboard.
- **Open draft in T3 Code** passes the edited text in a local URL to T3 Code (Beta) in Applications. Leave the link blank for a new conversation or paste a thread share link from T3. The link stays in memory until you open another movie or close the app. Choose the provider and model in T3, review the text and send it there. Splicenote never sends the message, attaches media or reads the conversation.
- The [T3 v0.1.17 link format](https://github.com/pingdotgg/t3code/blob/v0.1.17/packages/shared/src/promptLinks.ts) limits prompts to 8,000 UTF-16 units. Splicenote accepts only `https://app.t3.codes/threads/<environment>/<thread>` or `t3code://threads/<environment>/<thread>` without extra parameters. It extracts the IDs locally and opens only a `t3code:` URL. Use Copy for longer text or if the app is unavailable.
- Use **⌘Z / ⇧⌘Z** for undo and redo. The last 40 changes are kept in memory until another movie is loaded or the window closes.
- **⌘E** exports a snapshot of the current trim with audio where present. Choose a new filename. Keep the app open until **Show export** appears.

The app atomically saves each accepted change to a JSON review under `~/Library/Application Support/Splicenote/Reviews/`. Reopening the same unchanged source restores the trim and comments. A changed path, file size, modification time or duration starts a separate review. Original media stays in place. Unsaved text and the undo stack do not persist.

## Tests

```sh
(cd core && blood check && blood lint && blood test --engine native --release)
./build.sh test
```

The core tests need only Blood and its native toolchain. The Mac integration tests also require an active desktop and FFmpeg with libx264 plus ffprobe on PATH. They generate a four-second grayscale ramp with a tone in a temporary directory. The tests seek, pin a Unicode note, trim frames 13 through 84, undo, redo, prepare a draft, reject overwrite, export, and reopen in another process. They independently check all 72 decoded frame luminance values and the audio stream duration. A separate window harness exercises the production view and player against the same fixture. Local link tests cover encoding, invalid destinations and prompt length without opening T3 or changing the clipboard. Temporary media is removed afterward.

## Implementation and limits

- [Blood editor](core/editor.blood) owns the cut model, validation, source-time math, seek and playback planning, trim hit testing, history, note operations, draft text and export range. Its generated C header connects the static library to the Mac target. Time uses 600,000 ticks per second.
- [Mac bindings](mac/) use SwiftUI and AppKit for native views, input, panels and clipboard. AVFoundation provides the player, thumbnails and highest-quality MP4 export. The host maps JSON to the Blood interface, writes approved snapshots and reports OS errors.
- One continuous range per movie. No multi-clip assembly, grading, waveform, animation generation, relinking or cloud sync. Format support depends on AVFoundation. Frame snapping uses rounded nominal frame duration. Variable frame rate, long-duration drift, HDR, unusual audio layouts and frame accuracy across codecs are unverified. Files over seven days are rejected.
