# Local API

OpenHiggsfield has two local HTTP services. Choose the one that owns the operation you need. Both listen on the computer running them. The public studio and a static self-hosted copy serve web files only.

| Goal | Service | Default address |
| --- | --- | --- |
| Read Library, edit projects with an assistant, or use system speech | [Web helper](#web-helper) from `browser-studio/` | `http://127.0.0.1:4747` |
| Inspect hardware, install models, or send a generation request from a script | [Paired runner](#paired-runner) from `runtime/` | `http://127.0.0.1:8789` |

The desktop launcher opens the UI at `http://127.0.0.1:4934/` and pairs it with a runner on a temporary port. Use the standalone runner below for a fixed API address.

## Web helper

From the repository root with Node.js 24 and npm installed, run the following. The [start script](../browser-studio/scripts/start.mjs) installs missing build tools, builds the site if needed and opens the local page.

```sh
cd browser-studio
npm start
```

In another terminal, check the helper with `curl http://127.0.0.1:4747/api/health`. Expect `{"ok":true,"name":"openhiggsfield"}`. If you set `PORT`, use that port instead.

| Request | Response |
| --- | --- |
| `GET /api/voices` | A `voices` array of system voice IDs and languages. Linux uses espeak-ng. |
| `POST /api/speak` | WAV audio. Send JSON with `text` up to 5,000 characters and an optional `voice` ID. |
| `POST /mcp` | JSON-RPC for a connected assistant. Requires the MCP bearer token and JSON up to 64 KiB. |
| `POST /api/v1/tools` | Send `{}` with the same bearer token to see supported tools, input schemas and permissions. |
| `POST /api/v1/tools/<name>` | Send the named tool's JSON arguments. The helper checks the current app permissions. |

To save a line using the system's default voice, run the following while the helper is open.

```sh
curl --fail --silent --show-error http://127.0.0.1:4747/api/speak \
  --header 'Content-Type: application/json' \
  --data '{"text":"The next train leaves at noon."}' \
  --output announcement.wav
```

The helper also forwards a [limited set of ComfyUI and Replicate calls](../browser-studio/apps/runner/src/server.ts) for the web app. Keep it on loopback.

The local studio uses `/api/imagineart/` for [ImagineArt image and video requests](provider.md#use-imagineart-for-images-and-video) and `/api/modules/` for [optional Python tools](local-model.md#install-a-python-tool). Open the page served by the helper to use these routes. The helper checks the page origin and rejects an Authorization header on the ImagineArt routes. Supply the key at startup with `npm start -- --imagineart`.

### Connect an assistant over MCP

On the local page, open **Set up MCP** or append `#/mcp` to the studio address. Choose your client and copy its settings into your private configuration. Keep **Ask before each picture or clip** on to review generation requests. The client can also read your library and edit projects. Only connect trusted clients.

Keep the page open. Requests go to the last connected tab. After restarting the helper, copy the settings again. Start with `tools/list` to see the [tool schemas](../browser-studio/apps/runner/src/mcp.ts). For example, `list_projects` returns IDs to pass to `read_project`. Generation tools return a job ID for `check_job`. Replicate is unavailable through this bridge.

### Call tools from a script

In the local **MCP** screen, open **Command line** or **API** and expand **Advanced setup**. Copy the session setup into Bash or Zsh and enter the token at the hidden prompt. The page gives commands for your helper port and local script path. Use **App permissions** to limit access. The settings apply to every client using this session.

For a first API request, send `{}` to `/api/v1/tools`. Send `{"kind":"image","prompt":"A blue teapot"}` to `/api/v1/tools/estimate_cost` to request an estimate without submitting a generation. Keep the local tab open. After submitting a job, pass its `jobId` to `check_job`. For a finished file, allow downloads and use `get_result`, passing each returned `nextOffset` as `offset` until it is omitted.

**Disconnect all apps** revokes access for new requests. Reconnect and copy fresh settings after disconnecting or restarting the helper. A provider may continue processing requests it has already accepted.

## Paired runner

From the repository root, start the [runner](../runtime/server.mjs) with Node.js 22.23 or later and npm.

```sh
npm ci --prefix runtime --ignore-scripts
node runtime/server.mjs
```

Use the pairing token it prints as a bearer token on every request. It is separate from the MCP token and provider keys. In another Bash or Zsh terminal, run the first line, paste the token at the hidden prompt and press Enter. Then check the connection.

```sh
read -r -s RUNNER_TOKEN
printf 'Authorization: Bearer %s\n' "$RUNNER_TOKEN" |
  curl --silent --show-error --header @- http://127.0.0.1:8789/status
```

`GET /status` returns `comfy`, `models`, `providers`, GPU and disk information, `recommendation`, `manualOptions`, `reason`, `installing` and `progress`. It checks the machine without submitting a job. Configured provider names do not establish credit or key validity.

Use `Content-Type: application/json` for POST requests. The maximum body is 16 MiB including base64 data. When you finish, stop the runner with Ctrl+C to revoke the token and run `unset RUNNER_TOKEN` in the client shell.

### Generate an image

If `models` includes `Z-Image Turbo` and `comfy` is true, this request renders a local draft and writes the response to `result.json`.

```sh
printf 'Authorization: Bearer %s\n' "$RUNNER_TOKEN" |
  curl --silent --show-error --header @- http://127.0.0.1:8789/generate \
    --header 'Content-Type: application/json' \
    --data '{"provider":"comfyui","model":"Z-Image Turbo","prompt":"A blue teapot","width":512,"height":512}' \
    --output result.json
```

`POST /generate` waits for the result. Its `image` field holds a base64 PNG, JPEG or WebP data URL. To keep the result in Library, decode the image to a file and import it. For local edits, see the [image and mask format](../runtime/workflows/README.md#paint-a-selection).

For a [configured provider](provider.md#use-a-key-with-the-runner-api), send `provider` set to `imagineart`, `fal` or `replicate` and a text-only `prompt` of 1–2,000 characters. **A direct API call can spend credits immediately.** The browser's confirmation dialog only applies to the launcher UI.

### Submit a local video

Send `{"model":"wan-t2v","action":"inspect"}` to `POST /local-video`. When `canInstall` is true, review the [pack size](local-model.md#check-space-and-memory) before changing the action to `install`. Poll `GET /status` for download progress, then inspect again.

When `ready` is true, submit a job to the same route.

```json
{
  "model": "wan-t2v",
  "action": "submit",
  "prompt": "Sunlight moves across a ceramic teapot",
  "seconds": 3,
  "ratio": "16:9",
  "seed": 42
}
```

Choose 3, 4 or 5 seconds, a ratio of `16:9`, `9:16` or `1:1`, and an integer seed from 0 to 2147483647. To check or stop a job, send the same `model`, the returned `id` and an `action` of `status` or `cancel` in the same session. A completed job returns an MP4 data URL in `video`.

### Other runner routes

| POST route | How to use it |
| --- | --- |
| `/install` | After reviewing the [model and size](local-model.md#check-space-and-memory), send `{"id":"z-image"}` for an eligible machine. For a restricted model in `manualOptions`, send its `id` with `manual: true` and `acceptLicense: true` only after accepting its licence. A 202 response starts the download. Poll `GET /status` until `installing` is false and check `error`. |
| `/agent` | Send `{}` to list local [Ollama models](../runtime/adapters/agent.mjs) on port 11434. Supply `model` and `messages` to draft an image prompt. |
| `/media` | Paid [fal media jobs](../runtime/adapters/media.mjs) require `FAL_KEY`, a supported `kind` and an `action`. Use `submit` with `confirmed: true` only after reviewing charges. Use the returned `requestId` and the same kind for `status` or `cancel`. |
| `/score` | [ACE-Step](../runtime/adapters/score.mjs) requires a separate local service on port 8001. For original work, send `action: "submit"`, `original: true`, a `prompt`, `lyrics` (empty string for instrumental), `seconds` (10–300) and `tempo` (60–180 or `null`). Poll with `action: "status"` and the returned `requestId` until `data` contains an MP3 data URL. |
| `/start-comfy` | Reserved for the desktop launcher's own page and paired session. Open ComfyUI yourself with the standalone runner. |

Runner errors return JSON with an `error` message. Check the request for **400**, refresh the token for **401**, check the host and origin for **403**, and inspect the device state or queue for **409**. Before retrying a paid job, check its provider history.

[Troubleshooting](troubleshooting.md) · [Manual](README.md)
