# Paid providers

## What happens when you press Generate

In Settings, connect your own ImagineArt, fal.ai or Replicate account and choose a provider or Auto. Auto shows the connected providers that serve the model. In Image or Video, check the model and output count, the provider's estimate and any adjustments. Choose **Run on** the provider you want or **Cancel**. The provider receives your inputs only if you continue. An estimate can change with measured duration, resolution and other input details. **Price unknown** means the studio cannot calculate it. It can still cost money.

Specialist tools use the same local planner. When a run needs paid generation, the studio asks you to review all the paid models, job counts and providers together. Check the provider names carefully for multi-step workflows. The studio cannot cancel an accepted ImagineArt job at the provider. Stopping collection in the studio can still leave a charge.

- Generation, Canvas, Cinema, photo apps, camera moves, dubbing, audio tools, Layers jobs, Shorts, editing tools, storyboards, marketing and other synchronous browser starts are held in a database transaction. Closing the review leaves no queued run.
- Longer jobs such as a character swap or series use a preflight plan. Approved background work is restricted to the providers, models, operations and job counts it showed. An ad batch pins the chosen image provider before its copy is written.
- Cloud channel avatars use **Draw an avatar** on the saved channel. A cloud Explainer waits at script review before rendering. Training asks for confirmation of the selected dataset and trainer before the upload starts.
- An approval is tied to the viewer, route, draft and planned charges. It expires after ten minutes and can start only one run. The database stores an opaque ID, a fingerprint and the expiry. An expired or changed run must be reviewed again.
- A selected provider with no matching route or working key does not silently use another key. A failed upload, rejected credential, empty balance and interrupted submission need different recovery steps. Check the provider's history before retrying an interrupted submission.
- H3 Lite and H3 HighSpeed reference videos on Replicate require public links. The review warns that fal.ai hosts these files under your fal.ai account. Each provider receives only its own credentials. Cancel if you need private hosting.

The review applies to interactive browser requests. Programmatic callers using the existing API, agent workflows and scheduled automation have their own authorization and review paths. This check covers media generation through the three providers. Any separately configured writing service has its own terms and pricing.

## Reproduce the offline checks

Run these from the studio root with dependencies installed. The tests use temporary data, in-process adapters and loopback services. They do not require a provider account.

```sh
node_modules/.bin/vitest run tests/paid-review.test.ts tests/run-review.test.ts tests/account-keys-providers.test.ts tests/account-keys-redaction.test.ts tests/imagineart.test.ts tests/imagineart-studios.test.ts tests/byo-keys-static.test.ts --maxWorkers=1
```

For the browser check, start a local production build in demo mode with a disposable data folder and no connected services. Point `CHROMIUM_PATH` at a local Chromium or Chrome executable and use the running server's loopback port.

```sh
node scripts/check-provider-controls.mjs 3433
```

The browser test intercepts writes, blocks external requests, checks cancellation and submission for each provider, and exercises the shared multi-provider dialog at 390 and 1440 pixels. Screenshots go into `coverage/provider-controls`. These checks cannot establish live billing or delivery.

## Catalog and delivery

The checked-in ImagineArt snapshot from 28 December 2026 contains 74 endpoint definitions. Some frame endpoints support both a start frame and a start plus end frame. The catalog tests compare supported fields, ranges, optional inputs and prices against that snapshot. The adapter test submits every route to an in-memory service, reads the body after validation, then collects a result using the returned ID. A completed job must have at least one file of the requested type. See the provider's [model fields](https://docs.imagine.art/api/models) and [generation lifecycle](https://docs.imagine.art/api/generations).

For fal.ai and Replicate, the saved input sets cover 348 fal.ai and 24 Replicate endpoints. Another set contains complete schemas for 45 fal.ai and 3 Replicate endpoints. The response tests pass every direct route through its adapter using a saved output schema or example where available and a local sample for the remaining input-only schemas. A chained task runs through the individual routes it calls. This covers the [fal.ai queue](https://docs.fal.ai/model-apis/model-endpoints/queue) and [Replicate predictions](https://replicate.com/docs/reference/http), including failed jobs, missing IDs, expired outputs and generated file lists. The snapshots may lag changes on the hosted services.

```sh
node_modules/.bin/vitest run tests/provider-conformance*.test.ts tests/provider-responses.test.ts tests/providers.test.ts tests/fal-*.test.ts tests/replicate-*.test.ts tests/imagineart*.test.ts --maxWorkers=1
```

The large transcription test needs `ffmpeg` on PATH or `FFMPEG_PATH` set to the executable. The other checks run without it.

## Live verification by the owner

Only the account owner should do this. Running a job spends provider credits. No live job, actual charge or hosted output was verified by the offline checks. Repeat the following for each service you want to verify.

1. On your own private installation, go to **Settings → Engine mode**, choose **Open source + paid APIs**, and make sure demo mode is off. Note the current settings so you can restore them.
2. Check that provider's balance, spending limit and recent jobs. In **Settings → Paid API configuration**, use only the matching field. Use **Save & test**, then select the service under **Preferred provider** and save. Keep keys, account details and signed links out of reports.

   | Service | Field | Account area |
   | --- | --- | --- |
   | fal.ai | fal.ai API key | [Dashboard](https://fal.ai/dashboard/keys) |
   | Replicate | Replicate API token | [Account](https://replicate.com/account/api-tokens) |
   | ImagineArt | ImagineArt API key | [Platform](https://platform.imagine.art) |

3. Open `/image?model=nano-banana-pro` and choose **Cloud**. Set one picture, no attachments and no prompt enhancement. Use an original test prompt such as “An orange paper boat beside a ceramic cup on a pale wood table.” Press **Generate**, check the service, model, output count and estimate, then **Cancel**. Confirm no job appeared in the provider history.
4. Only if you accept the price, reopen the review and press **Run on** the selected service once. If the provider differs, pricing is unknown, or the service is unavailable, cancel and diagnose first. Record the provider, model, estimate, actual charge and elapsed time. Confirm only one job appeared on that service.
5. Open the output in **Library**. Reload the page, reopen the result and download the picture. Check that the file opens locally. If a job fails or a connection breaks, compare the studio status with the original job in provider history before retrying. Record only the error category. A new run may be billed again.
6. To check recovery without starting a second billed job, remove the test credential if you added one solely for this check. Leave the provider selected and verify the studio asks for a connection or offers settings. Stop before any further submission. Restore your preferred provider and engine mode.

## Implementation sources

The implementation reuses [Fuobe](https://github.com/workingprototype/Fuobe) (MIT), including its generation capture, SQLite transactions, provider adapters and per-account credentials. The [Replicate client](https://github.com/replicate/replicate-javascript) and [fal JavaScript client](https://github.com/fal-ai/fal-js) describe individual provider calls. Neither handles a studio review spanning several providers and a local job queue. The review uses the existing local planner so no new client or secret reaches the browser.
