# Studio lessons and help

Open `/academy` to study framing, camera movement or night lighting. Each exercise adds one original direction to a draft. Copy the prompt, open the draft in Image or Video, or mark the exercise complete. A checkmark records progress on this device. Opening the draft passes its words in the address and leaves generation to the person using the studio.

`/creator-hub` opens `/creator-hub/help-center`. Search for a task, open a tool or find the account article about permissions and commercial use. Read permissions and applicable terms before deciding whether to distribute a result. The article links directly to the [US Copyright Office discussion of human contributions](https://www.copyright.gov/newsnet/2025/1060.html). It offers general context, not a determination of any project’s legal status.

The image prompt guide offers three editable sentences and a reset control. Review your subject, viewpoint and light before opening an image draft. The guide uses models already supported by the studio.

[Fuobe](https://github.com/workingprototype/Fuobe) supplies viewer-local lists and existing studio draft handling under MIT. [MiniSearch](https://github.com/lucaong/minisearch) was evaluated. An exact word filter over twelve static topics gives predictable empty states without an additional index or service. Lessons and examples are original. The publicly visible section positions and breakpoints informed layout, without downloading example media.

Run `node scripts/check-studio-learning.mjs` to verify stored captures and outcomes and `node_modules/.bin/vitest run tests/studio-learning.test.ts tests/shell-logic.test.ts --maxWorkers=1` for current source checks. Set CHROMIUM_PATH and append `--disposable 3435` to refresh the browser review on a private loopback installation. All writes and external requests are blocked.

## Production review

The 390 × 844 and 1440 × 900 runs exercised three lessons, nine directions, progress after navigation, a cleared search, filtered help, the account article, the prompt builder and transfers to two different image drafts and one video draft. No generation was submitted. A separate pass on the Image screen restored the original unsent text after two linked prompts, preserved edits on same-link reload and checked the requested model and aspect. Run `node scripts/check-composer-links.mjs` to verify all ten captures. Both capture scripts take `--disposable 3435` for regeneration against an isolated owner server.

Public comparison data below gives heading left, top, available width and font size in CSS pixels for phone and desktop. The page uses original wording, so line counts differ. Measurements of the public pages retained geometry only.

| Page | Public phone | Studio phone | Public desktop | Studio desktop |
| --- | --- | --- | --- | --- |
| Academy | 16,120,358,36 | 16,120,358,36 | 245,192,951,48 | 245,192,951,48 |
| Creator hub | 57,118,277,30 | 65,118,260,30 | 534,172,373,40 | 544,172,353,40 |
| Help center | 65,118,260,30 | 65,118,260,30 | 544,172,353,40 | 544,172,353,40 |
| Rights | 20,150,350,30 | 20,148,350,30 | 360,148,720,48 | 360,148,720,48 |
| East reach | 21,129,348,32 | 21,129,348,32 | 75,163,914,40 | 75,163,914,40 |
| Riptide | 21,129,348,32 | 21,129,348,32 | 75,163,914,40 | 75,163,914,40 |
| Tokyo night | 21,159,348,32 | 21,159,348,32 | 75,163,914,40 | 75,163,914,40 |
| Prompt builder | 16,84,358,28 | 16,84,358,28 | 80,212,1280,64 | 80,212,1280,64 |
