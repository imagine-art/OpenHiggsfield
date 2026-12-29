# FX

Open `/fx` and search for a tool or an app. Press Enter once to reach the first result, again to open it. Escape clears the query. Use the bookmark on a result to put the shortcut above the categories. A bookmark lives on this device. Search lives in the address, so reloading or sending a filtered link keeps the same query.

[Fuobe](https://github.com/workingprototype/Fuobe) supplies the MIT area registry, navigation, active section tracker, local lists and internal links. [cmdk](https://github.com/dip/cmdk) is a good fit for the studio's existing global command palette. In the FX page each row needs separate links and bookmark buttons, so the new component uses ordinary keyboard-accessible lists and links. Owner controls and retired tools are excluded as appropriate.

The public `/fx` route returned a 404 at 390 and 1440. There was no accessible FX screen to match. This view follows the studio's other area pages. Illustrated cards use original art.

| Width | Search box | Behavior |
| --- | --- | --- |
| 390 | x16 y180, 358 × 44 | Single-column search results above two-column cards and a horizontal category strip |
| 1440 | x144 y234, 576 × 44 | Multi-column result list above five category links |

Run `node scripts/check-fx-tools.mjs` to verify the 22 original local captures and recorded outcomes in `coverage/studio-fx`. Run `node_modules/.bin/vitest run tests/fx-picker.test.ts tests/nav-areas.test.ts tests/hydration-guard.test.ts --maxWorkers=1` against the active sources. For a fresh pass set CHROMIUM_PATH and append `--disposable 3435` to the browser command using an isolated loopback install. The browser verifies all five categories, a long empty search and recovery, a restored deep link into Apps, save, reload, unsave and keyboard access to Motion control. All writes and external requests are blocked.
