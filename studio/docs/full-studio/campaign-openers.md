# Campaign starting points

These pages open the existing ad and marketing tools. Layout previews use original illustrations and local motion. Opening a template does not queue a job.

| Address | Try it |
| --- | --- |
| `/ads-studio-intro` | Step through the layout fan, then open Brand Studio to choose product assets. |
| `/commercial` | Filter by creative approach or search the catalog. Choose a layout to load its editable controls. |
| `/drama-ads-intro` | Choose a story, play or pause its three illustrated beats and edit the script. Marketing receives the script as an editable draft. |
| `/marketing-studio-intro` | Select a layout in the rotating gallery or browse the entire catalog. |
| `/url-to-video` | Read the product-link requirements and open the product importer. The landing page never fetches a link. |

**Private drafts.** The script handoff stores a short-lived draft in the current tab and passes its identifier in the address. The address contains neither the script nor an instruction to generate. Keep a copy of the script when moving between devices.

## Reuse

The pages use [Fuobe](https://github.com/workingprototype/Fuobe) template previews, editor and catalog and [React](https://github.com/facebook/react) controls. Both are MIT. We reviewed [Embla Carousel](https://github.com/davidjerleke/embla-carousel) for the gallery. The five-card fan needs fixed perspective positions and a single active destination. Existing local controls provide keyboard and pointer navigation without an extra scrolling dependency.

## Verification

Use a disposable local owner build with demo mode off. Set `CHROMIUM_PATH` to Chrome when needed. The browser check blocks external requests, product extraction and generation.

```sh
node scripts/check-campaign-openers.mjs --run 3435
node scripts/check-campaign-openers.mjs
node_modules/.bin/vitest run tests/campaign-launch.test.ts tests/marketing-brief.test.ts tests/marketing-catalog.test.ts tests/shell-logic.test.ts tests/home-first-paint.test.ts --maxWorkers=1
```

## Screen measurements

The table compares the public entry and local production screen at 1440 × 960 and 390 × 844. Numbers are CSS pixels from the top left. The 52 px header has its own row here. A public hero that runs under its header starts at 0 and the equivalent local content starts at 52.

| Page | Desktop comparison | Phone comparison |
| --- | --- | --- |
| Ads | Both titles start at y 128 and use 64 px type with a 72 px line. The 216 × 56 buttons start at 612, 740. Our five original cards link to editable templates. | Both titles start at y 112 and take 88 px in two lines of 40 px type. The 197 × 56 buttons start at 97, 690. Our title uses original centered wording. |
| Commercial | Both headings occupy 1408 × 80 at 16, 68. The studio adds a text search and a clear action next to the category filters. | Both headings occupy 358 × 36 at 16, 68. Both first tiles occupy 175 × 131 at 16, 196. The search button opens an inline field. Escape returns focus to that button. |
| Story | Both 608 × 342 players start at 416, 261. Local play moves through original illustrated beats, with a separate editable script below. | Both players occupy 241 × 136 at 87, 162. |
| Marketing | Both 72 px headings start at y 148. The action starts at y 300, and the center preview measures 358 × 280 at 541, 454 in both. | Both 44 px headings start at y 200 with two lines. Both center previews occupy 184 × 144 at 103, 510. |
| Product link | Both 56 px headings start at y 332. The 60 px buttons start at y 508. The studio opens a local importer. | Both 40 px headings start at y 256. The 68 px buttons start at y 452. |

The public examples use branded media, a longer category list and a service-specific script launch. The local studio uses original illustrations, search and filters for its seven available approaches and a direct handoff to the editable script. The play controls step through a local storyboard. The two illustrated galleries have a single active card in the keyboard order, with Previous and Next to bring any card into reach. The product page frames the main action with illustrations.

The local replay recorded 17 desktop and 18 phone states in `coverage/campaign-openers`, with 50 templates in the owner catalog. It verified all filters, an empty search, recovery, keyboard focus in search and both galleries, story controls at 320 px, a template handoff, playback, a rejected empty script, a successful private script transfer, both rotating galleries and both FAQ answers. No sign-in or provider was used. The five focused files passed 101 tests.
