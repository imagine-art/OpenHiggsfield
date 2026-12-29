# Live Edit

The signed-out public address returned a missing page at both widths. Its geometry appears beside the studio in `coverage/studio-pair`. The image editing guide (`/image-editing`) describes adding a source and supplying a change. The interactive editor uses Fuobe's step history, a full-width stage and prompt bar, with secondary controls in Live settings on phones. Authenticated layout measurements are unavailable.

[Fuobe](https://github.com/workingprototype/Fuobe) (MIT) already handles two transports, lossless source tracking, an adaptive render schedule, and step history. A generic state history library such as [redux-undo](https://github.com/omnidan/redux-undo) cannot restore local originals, honor in-flight cancellation, or coordinate the renderer. We kept the existing modules.

Run `node scripts/check-live-session.mjs --run PORT` using CHROMIUM_PATH and a disposable loopback owner studio. The script blocks external traffic. It simulates session metadata, refuses render requests and exercises an interrupted connection, retry, undo and redo, recovery from invalid settings, a missing extension, and draft recovery after reload. `node scripts/check-live-session.mjs` verifies the completed checks and screenshot digests. The separate Mirror review uses a real camera test stream and facial tracking. No Qwen image edit inference is claimed here.
