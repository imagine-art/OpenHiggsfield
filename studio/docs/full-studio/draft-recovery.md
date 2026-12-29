# Resume a project after a connection failure

The studio checks the selected model before starting work. If a file is missing, use **See how** to review it or **Check again** after reconnecting. Close the sheet to keep editing without starting a job. A failed request leaves the prompt in place. You can change the words and try again. When the tab reloads, the studio checks whether the saved choice is still available.

A shortcut for the smaller GPU previously reset the chosen image shape on every refresh. The studio now restores a matching model's settings when the browser reloads a model-only address. A newly opened URL, a supplied image, a preset and a new prompt keep their own settings. The source, mask and brush history have their own checks in [Region editing](region-edit.md).

## What we compared

Both public Image paths led to the public introduction. Its heading, upload, settings and prompt geometry were matched on [the launch screen](launch.md). The public /video path returned a missing page. We used the public workflow guides for the signed-in editor controls and checked the local interfaces at 390 × 844 and 1440 × 900. The public introduction stays separate from the workspace and its private saved files. Desktop presents choices in a popover and phone uses a sheet. The photo and movie pickers, shape settings, prompt, first setup failure and subsequent refusal are recorded separately.

## Repeat the checks

Run `node scripts/check-studio-drafts.mjs --run 3435` with `CHROMIUM_PATH` on an isolated production owner server in open mode, with demos off. All writes are intercepted in the browser. The recorded cases cover Z-Image Turbo at 4:3, Wan 2.2 5B at 9:16 and Qwen 2.1 at 3:4. The first press opens an unavailable setup sheet and sends zero jobs. Close it and reload with a ready status. A simulated 403 then denies access. Change the prompt and retry into a simulated 503. The requests must retain the model, aspect ratio and operation. The retry must include the new words. The check fails on an unexpected submission.

For the wider recovery check, run these recorded checks without network or inference.

- `node scripts/check-studio-drafts.mjs` verifies the six draft cases.
- `node scripts/check-settings-screens.mjs` checks recovery from a failed connection report and a working filter after the retry.
- `node scripts/check-editor-recovery.mjs` checks a failed save, a conflicting edit in another tab, restoring a copy and a missing project.
- `node scripts/check-canvas-pixel.mjs` checks a local multi-stage run, stop, retry and reopen, with the final picture and movie viewed on a phone.
- `node scripts/check-ad-campaign.mjs` checks stopping and retrying an export on both sizes.

Only the separate model records count as model output. A blocked submission is evidence of recovery behavior.
