# Private comparisons and short-film screenings

Use `/arena` to compare your own files. These are personal results. This studio does not publish votes, retrieve public rankings or send contest entries to another service.

## Review two files

1. On the rankings page select Video, Image or Motion design. Choose **Compare a pair**.
2. Choose two clips or two pictures in the Library, or add files from this device. Name each model, technique or take. Select **Text** or **Reference** to keep those comparisons separate.
3. **Start blind review** hides the names and shuffles the files. Move the divider with the pointer or arrow keys. For clips, use **Play both** to play them together.
4. Enter optional notes and choose the left take, right take or a tie. The source names appear with the decision. Undo a vote to review the same pair again, or choose **Next pair**.
5. Open **Rankings** to see results by format and source type. The latest round can be removed there. Download the JSON report to keep your notes.

Each format starts at 1,000 points with an Elo update factor of 32. A tie contributes half a point to the update. The win percentage counts outright wins. Filters replay the matching rounds in order. Two sources with the same name, ignoring capitalization, share a score. Use different names to separate takes.

The log holds 250 rounds in the viewer’s tab. The exported log contains source names and notes, without file addresses. The uploads themselves remain in the Library.

## Run a private challenge

At `/contests/arena-zero`, review the original **Night crossing** prompt and rules. Start a private Cinema project, or choose a finished clip. **Entries** accepts up to 24 playable films from 1 to 180 seconds each. Add a title and story. Play the entries, shortlist, leave notes and select a winner. Choosing another winner returns the previous one to the shortlist.

This is a local screening, with no public entry, prizes or outside judges. Download the report before closing the tab. It includes title, description, duration, decision and notes. Removing an entry leaves its clip in the Library. Cinema projects are saved independently.

## Existing components

We use [Fuobe](https://github.com/workingprototype/Fuobe) for the picker, synchronized playback, comparison handles, draft storage and Cinema projects, [TanStack Query](https://github.com/TanStack/query) for requests and [Zod](https://github.com/colinhacks/zod) to validate saved entries. All three are MIT. We reviewed [image-ranker](https://github.com/QuentinWach/image-ranker) and [Kura](https://github.com/onlaj/Kura). The former focuses on pictures and the latter is a separate GPL application. The studio already supports both pictures and video in the same private Library. The small local scoring and review functions use those existing tools. No code from either ranker was used.

## Screen comparison

The public image and video rooms redirect signed-out visitors to sign-in. We reviewed the public ranking and challenge material and used the private studio’s own controls in both rooms. No account was used for this check. The public ranking has population totals and model prices. We show only the current viewer’s results, with an empty state until the first decision.

| Route | Desktop | Phone |
| --- | --- | --- |
| `/arena` | 52 px header, side navigation, 1180 × 338 panel with 40 px heading, tabs, scores and round history | Compact horizontal navigation, stacked score filters and results |
| `/arena/image` | Two picture slots and a draggable split | Stacked picks with touch and keyboard controls |
| `/arena/video` | Paired players with a shared clock, divider and notes | One stacked review with playback above the decision buttons |
| `/contests/arena-zero` | 52 px challenge navigation, illustrated full-height cover and four steps | Compact section controls, stacked actions and single-column judging |

## Replay

Use a local disposable owner build with demo mode off. Set `CHROMIUM_PATH` to Chrome if necessary. The browser replay takes original clips from the campaign and Reframe checks, draws two PNGs and limits writes to those four new uploads and its uniquely named test project at each width. It deletes those IDs on exit. Generation and external requests are blocked.

```sh
node scripts/check-arena-flow.mjs --run 3435
node scripts/check-arena-flow.mjs
node_modules/.bin/vitest run tests/arena-records.test.ts tests/viewer-storage.test.ts tests/compare-source.test.ts tests/shell-logic.test.ts --maxWorkers=1
```

On the 1440 × 900 screen the public and local ranking panels both begin at 256, 56. Both headings occupy 337 × 96 at 332, 118 with two 48 px lines. At 390 × 844 the public route has a 52 px bar, a row of links, a centered heading and ranking bars. Our working phone view uses left-aligned text in the 390 × 246 panel and a 350 × 70 heading. It shows an empty state until you vote. The public challenge puts a second set of links beneath its header. The local page combines private project, rules and judging links into one 52 px row over its full-height introduction.

The production replay captured 23 states per width in `coverage/arena`. Each width picked four files, saved a tie and a video decision, reopened a winner and notes after a reload, exported both JSON reports and removed the test records. The focused four-file suite passed 71 tests.
