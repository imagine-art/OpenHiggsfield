# Checking the source edition

The source package built from `0bdbbfa69c48` on 29 December 2026 passed two identical builds of the source archive. It was extracted into a fresh directory without an existing dependency tree, data, credentials, inherited gallery or Git history. Node 22.24.0 and pnpm 10.34.9 installed 840 packages using the local package cache. The native SQLite query and sharp PNG operation worked. Lint passed. The production build completed with 809 statically generated page variants. The local production server started on loopback with placeholders off.

The production audio worker encoded two seconds of mono and stereo test tones. Chrome decoded each MP3 with the expected duration, channel count and frequencies. This checks the packaged WebAssembly encoder, worker loading and playback. It uses no microphone or remote provider.

The main controls passed checks on Home, Image, Video and Editor at 390 × 844 and 1440 × 900 in Chrome. Each phone view also rotated to 844 × 390 and back. For each route the test takes the skip link, focuses the main landmark, steps forward through five controls, steps back, checks live regions and confirms that controls can be reached by touch. It checks for page errors and viewport overflow. This is an automated browser review. Physical devices and screen readers still require separate testing.

## Repeat from a maintainer checkout

Run `python3 scripts/check-source.py`. Make an empty folder, copy `coverage/source-audit.json` into it and extract the named archive there. Enter the extracted OpenHiggsfield directory. Install and start using the [source instructions](../source-edition.md). Add `--offline` to the install command only when your package store already contains all required packages. For a disposable check, select an unused loopback port and point `FUOBE_DATA_DIR` at a fresh folder outside the archive. Use open models and disable demo mode.

From the original checkout set `CHROMIUM_PATH` to the Chrome executable. Run the following commands, replacing PORT and PARENT with the chosen port number and the absolute path of the directory containing the audit file and extracted folder.

```sh
node scripts/check-main-access.mjs --run PORT
node scripts/check-audio-worker.mjs --run PORT PARENT/OpenHiggsfield
node scripts/check-audio-worker.mjs
node scripts/check-clean-install.mjs --record PARENT
node scripts/check-clean-install.mjs
```

The report records the archive checksum, package and runtime hashes, build routes, native module versions and screen evidence digest. The last command rechecks the local evidence without network access. Keep that exact archive beside the report’s parent folder in `coverage/`. Re-run the installation when preparing a new release.
