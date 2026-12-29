# Series and episode drafts

Start with a story on `/original-series`, `/short-drama`, `/short-drama-intro`, `/isekai-intro` or `/mangaka-intro`. Search the original outlines, play or step through the scenes, then choose **Edit this episode**. The editor at `/anime-studio` lets you revise, add, remove and reorder shots, choose a format and export the script as text.

Edits are kept in the current tab. Opening an example over existing work requires confirmation. Cancel to keep the edits. Review the draft before opening Storyboard. The editor offers **Restore previous board** after replacing a board. Save a copy before another transfer. A script and timed outline are planning tools. Generating frames and assembling the finished video are subsequent steps in Storyboard and the editor.

[Fuobe](https://github.com/workingprototype/Fuobe) supplies the MIT-licensed tab draft and Storyboard implementation. [Storyboarder](https://github.com/wonderunit/storyboarder) was evaluated. This integration uses the existing draft format and original scene text. No third-party implementation or artwork was imported.

## Verification

Run `node scripts/check-series-guide.mjs` and `node_modules/.bin/vitest run tests/series-guide.test.ts tests/viewer-storage.test.ts --maxWorkers=1`. The browser script takes `--disposable 3435` to refresh the evidence on an isolated owner server. The replay checks all 28 captures and reads back both exported scripts. At 390 × 844 and 1440 × 900, the browser tested filtering, timing, blank-scene prevention, reordering, reloading edits, cancelling replacement, two transfers and rollback into the actual Storyboard editor. Generation and upload requests were blocked.

The table compares the top and height of each visible title in CSS pixels. Several public titles used graphical lettering. The studio uses original, accessible text. For public surfaces without a heading we recorded the available section or loading state.

| Route | Public phone | Studio phone | Public desktop | Studio desktop |
| --- | --- | --- | --- | --- |
| /isekai-intro | 284,56 | 284,56 | 596,112 | 596,112 |
| /mangaka-intro | 148,101 | 148,101 | 100,101 | 100,101 |
| /original-series | 460,112 | 460,112 | 440,128 | 426,128 |
| /short-drama-intro | 132,114 | 132,114 | 357,171 | 357,171 |
| /short-drama | Section 52,527 | 364,56 | Section 52,463 | 224,64 |
| /anime-studio | Loading | Editable episode | Loading | Editable episode |
