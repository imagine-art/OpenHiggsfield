# Verify a local installation

## Workflow files and setup

Run these from the checkout after installing dependencies.

```sh
node scripts/comfy/audit-acceptance.mjs
node scripts/comfy/check-graphs.mjs
node scripts/check-public-media.mjs
```

The first check compares saved queue decisions with the exact bytes of the current workflows. The graph check follows each output back to the inputs. It catches missing bindings, dangling connections, cycles and unused nodes. It checks output port numbers where the library has a schema. It reports any node types without stored schemas separately.

If ComfyUI is running at `127.0.0.1:8188`, use `node scripts/comfy/check-graphs.mjs --local --all`. It reads only the node catalog. Missing nodes take precedence over missing default weights in the summary. Loader menus cannot confirm file integrity, alternate model compatibility, available memory or successful execution. The scripts leave the queue, installed files and saved validation records alone.

### Search the local workflow report

With ComfyUI running on this computer, run `node scripts/comfy/inspect-workflows.mjs`. Open `coverage/workflows/index.html` and search for a tool, file or add-on. The report checks the port lists on this installation and uses a complete alternate weight set when the standard files are missing. The file `coverage/workflows/summary.json` contains the same results for automation.

Add `--history` to compare local outputs with the exact graph version in the studio data folder. Without that flag the report leaves the history unchecked. An accepted queue entry or a clear file list does not prove a completed render. If a node is unavailable, check the external pack’s terms and compatibility before installing anything.

## Check saved ComfyUI results

After a real run, use `node scripts/comfy/check-completions.mjs` from the checkout. If you changed the data folder, set `FUOBE_DATA_DIR` to the same folder the app uses. Add `--require flux1-dev-t2i` to check one workflow ID. The command exits with code 1 if that ID has no matching job and 2 for invalid arguments or an unreadable database.

The report lists workflow IDs and counts only. It checks the owner's successful ComfyUI jobs against Library records and local files. Each listed output must belong to the job and have the recorded size. It skips placeholders, other accounts, held assets, links and missing files. It opens the database read-only, makes no network calls and never submits a job.

For a stricter check, run `node scripts/comfy/check-completions.mjs --current`. You can combine it with `--require WORKFLOW_ID`. New ComfyUI jobs record the SHA-256 of the template the studio loaded before applying the prompt, settings and model overrides. This check excludes older jobs with no recorded hash and jobs made from different template bytes.

The default report includes historical results by workflow ID. Neither report verifies the installed weights, the final customized graph or media quality. Open the result in Library to check playback or image quality.

## Browser tests with disposable data

These placeholder tests require the maintainer checkout with its local media. The [source archive](source-edition.md) disables demo mode even if you set the environment variable below. Use the [clean installation checks](full-studio/clean-install.md) for that edition. To try generation without a provider key, open Image and choose pixel art.

Use a clean checkout with no configured credentials. From a macOS or Linux shell, start a local production server with placeholders. This command points the app at an unused ComfyUI address.

```sh
pnpm build
FUOBE_DEMO_MODE=on FUOBE_DATA_DIR="$(mktemp -d)" COMFYUI_URL=http://127.0.0.1:9 pnpm start
```

In another shell, point `CHROMIUM_PATH` at your Chrome executable if Playwright has no installed browser.

```sh
node scripts/check-studio-layout.mjs 3000 --all
node scripts/studio-contact-sheet.mjs
node scripts/check-studio-flows.mjs 3000
node scripts/check-local-image.mjs 3000
node scripts/studio-contact-sheet.mjs --local-image
node scripts/check-colab-studio.mjs 3000
node scripts/studio-contact-sheet.mjs --colab
python3 tests/colab_gateway.py
```

The layout script checks phone, tablet and desktop widths and writes PNGs to `coverage/studio-layout/`. It reports failed responses, browser exceptions, horizontal overflow, missing images and some clipped labels. You can also name individual paths, for example `node scripts/check-studio-layout.mjs 3000 /editor /apps/app-character-builder`. Open `coverage/studio-layout/index.html` to compare the three widths and inspect spacing, legibility and intentional scrolling. The gallery includes prior captures in that folder. Keep it local if your pages show private content.

The flow script writes an edit and media to the disposable library. It checks a saved cross-fade and caption, decodes the MP4 and compares the download with the Library copy. It opens the notebook panels without pairing. It intercepts provider prices and submissions in the browser, checks cancellation and verifies each provider selection. There are no account sign-ins or real provider submissions.

The local image check simulates a missing SDXL checkpoint and then an installed one. It checks the setup target, opens Image on SDXL from Settings and reloads a direct model link with a prompt. It blocks installations and generation requests. Open `coverage/local-image/index.html` to compare the screens.

The Colab studio check also uses disposable data. It tests the three local setup links, imports a sample file, and pairs with a simulated notebook in Playwright. It compares the PNG and MP4 bytes saved by Image, Edit, Video and image Upscale at all three widths. It rejects truncated downloads and a PNG with no pixels before uploading. It also checks that a damaged video received on retry clears the earlier preview, even if the new file arrived with a matching transfer checksum. It checks the confirmation, task mismatch and disconnect paths and writes screenshots to `coverage/colab-studio/`. Open `coverage/colab-studio/index.html` to compare the screens. All notebook traffic is intercepted.

## Live checks for the owner

1. **ComfyUI** — Use a normal local session with placeholders off. Choose **Settings → ComfyUI → Check models**. Under **Your first local image**, review the suggested download and licence if needed. Use the model card to review the terms. Compare the file with **Expected SHA-256** using `shasum -a 256 FILE` on macOS, `sha256sum FILE` on Linux or `Get-FileHash -Algorithm SHA256 FILE` in PowerShell. Replace `FILE` with the downloaded path. Check again after installing. Open an installed model, verify its name in Image and run one small image. If you use another model, select **Open source** in Image and choose it there. Check the completed job in ComfyUI history and reopen its output from Library. Repeat for any video or audio workflow you plan to rely on.
2. **Colab** — Follow the [notebook guide](run-on-google-colab.md). Try step 3 in the notebook first. Check your remaining units before pairing. Stop and delete the runtime when done.
3. **Provider** — Only if you choose to incur the provider charge, connect your own key in Settings. Pick a specific provider and a compatible model. Check the estimate and cancel once. Confirm there was no job. For a live run, submit one output and compare the provider's job and charge with Library.

Keep keys, pairing codes, private prompts and account details out of test reports.
