# Apps gallery and introductions

Open **Apps** and use a category, search, or the heart on a card. The gallery keeps the selected search and category in the URL. The first three rows introduce fifteen tools. **Open editor** carries the selected local picture or video into its dedicated tool. The caption tool can also take a line of text. The editor is where you review any remaining files, settings, model, and cost before starting a job. Direct links to the existing app editors still work.

## Comparison at 1440 × 960 and 390 × 844

The public pages and these local pages were viewed side by side at both widths. Only local screenshots are saved. The studio keeps its own branding, palette, navigation, copy and original illustrations. No public example media, preset names, code or prompt text were imported.

- Apps (`/apps`) used a larger heading, a narrower desktop search, horizontal category navigation and portrait groups. In the earlier local page the desktop heading began at x144 y149 at 34 px. The current local heading begins at x96 y160 at 48 px and the phone heading at x16 y76 at 40 px. The search starts at y276 or y240 and is 44 px tall. The first grouped row starts at y396 or y420. These match the measured public positions. A phone shows part of the next card and scroll controls. The public cards sometimes failed to load on repeat visits. The studio also offers **Open custom app**, favourites and the searchable catalogue.
- Portrait (`/apps/ai-headshot-generator`), expand (`/apps/expand-image`), character (`/apps/character-swap`), cutout (`/apps/image-background-remover`), outfit (`/apps/outfit-swap`), performance (`/apps/recast`), transitions (`/apps/transitions`) and video cutout (`/apps/video-background-remover`) use a split desktop card with a square right panel. The local card uses a 1280 px container and 40 px heading. On phones the 358 px card stacks a 24 px heading, 326 px wide visual, file controls and action. The public controls vary by task. Here each page takes the first input. Additional references, the closing frame and output ratios are selected in the editor.
- Face (`/apps/face-swap`) adds a photo and video switch above the card. The video link opens the video editor. The local introduction includes a permission reminder.
- Camera (`/apps/angles`), light (`/apps/relight`) and portrait detail (`/apps/skin-enhancer`) place a heading and action over the lead media. Local artwork fills the panel on both widths, while the public examples include narrow desktop media and a comparison slider. Local controls are available in the editor. The introduction has no autoplay or simulated before and after result.
- Styling (`/apps/ai-stylist`) uses the split picker in this studio. The public content beneath the breadcrumb did not render reliably in the restricted read-only session. That portion has no verified visual match. The local clothing and accessory controls live in the editor.
- Colour (`/apps/color-grading`) and caption (`/apps/meme-generator`) use centred introductory text with a compact two-column desktop picker, stacked on phones. The public explanation and three illustrated steps occupy more of the first viewport. The local colour page also links to manual adjustments and the caption page offers a text field.

The local page header, licence-safe illustrations, instructions, editor controls and service availability differ from the public service. No signed-in view, model generation, paid operation or publication is covered by this page review.

## Checks

Use an isolated illustrated owner installation for the replay. The script adds one small, locally drawn image to Library per viewport. It blocks off-site requests and generation writes. Set `CHROMIUM_PATH` to the installed browser if Playwright has no local Chromium.

```sh
node scripts/check-app-pages.mjs --run 3451
node scripts/check-app-pages.mjs
node_modules/.bin/vitest run tests/app-destinations*.test.ts tests/app-restore.test.ts tests/record-pages.test.ts tests/preset-gallery-paint.test.ts tests/preset-lists.test.ts tests/nav-areas.test.ts tests/app-names.test.ts tests/tab-rows.test.ts tests/instant-tabs.test.ts --maxWorkers=1
```

The replay checks all fifteen short links, their matching editor paths, phone scrolling, persistent category and favourites, recovery from an empty search, an unknown path, and an upload with a caption arriving intact in the real editor. Its 76 screenshots and measurements are under `coverage/apps-pages`. The second command rechecks that local evidence without a running server.

The implementation reuses the existing [Fuobe](https://github.com/workingprototype/Fuobe) catalogue, tab row, media picker and editor handoff (MIT). [Radix](https://github.com/radix-ui/primitives) (MIT) supplies existing interaction primitives. [React Photo Album](https://github.com/igordanchenko/react-photo-album) (MIT) was considered for the gallery. The existing catalogue already keeps navigation, favourites and custom tools together, so it remains responsible for the list.
