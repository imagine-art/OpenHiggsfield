# Create and Studios

The two directories organize the self-hosted tools. **Create** groups tasks by input, including pictures, footage and sound. **Studios** groups complete workflows. Each directory has section links and a search scoped to its tools.

## What was compared

The signed-out Create address (`/create`) opens a video landing page. Studios (`/studios`) returned 404. Neither provided a public directory equivalent. We used the tool guide to review tool choice. No signed-in visual match is claimed. The public and local first views were reviewed side by side in memory. Only local illustrations and screenshots are used for evidence.

| Width | Public views | Local views and checks |
| --- | --- | --- |
| 1440 × 960 | A single video introduction with a prompt, and a missing-page notice | Global navigation, title, scoped search, pinned sections and four illustrated cards per row. Create includes a separate New creation action. Section headings arrive at y=161, eight pixels below the tabs. |
| 390 × 844 | A video introduction and call to action, and a missing-page notice | Search under the title, sideways scrolling section links, two cards per row and bottom navigation. Section headings arrive at y=116, eight pixels below the tabs. |

The desktop section indicator previously counted content covered by the fixed header. The indicator now measures the bottom of the tab strip on scroll and resize. A direct reload of the second section preserves the selected tab and the linked heading.

## Repeat the checks

Run these from the repository root on a disposable local owner installation with illustrated previews and demo mode off. Replace 3435 with that server’s port. Set `CHROMIUM_PATH` to a local Chrome executable when needed.

```sh
node scripts/check-studio-areas.mjs --run 3435
node scripts/check-studio-areas.mjs
npx --no-install vitest run tests/nav-areas.test.ts tests/instant-tabs.test.ts tests/tab-rows.test.ts tests/nav-search.test.ts tests/search-palette.test.ts --maxWorkers=1
```

The production pass covered both widths, 40 distinct local Create links and 61 Studios links present in the galleries, all section targets, a second-section jump and reload, no search matches and clearing the query. It followed the search results into Canvas and Upscale, returned with Back and opened the new creation prompt. No generation was submitted. The test checks link paths across the cards and follows the representative handoffs above. The focused suite passed 139 tests.

Each pass writes 26 local screenshots and `checks.json` under `coverage/studio-areas`. The second command checks the recorded geometry, route assertions and screenshots without starting a server.

The implementation keeps [Fuobe](https://github.com/workingprototype/Fuobe) (MIT), [cmdk](https://github.com/dip/cmdk) (MIT) and the existing browser scroll tracking. The sticky offset depends on the local navigation height.
