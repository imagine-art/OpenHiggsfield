# From a product brief to Marketing

**Marketing → Open template gallery** opens `/marketing-studio`. The owner can add a photo from this device or Library, write a description and choose **Video** or **Image**. **Open editor** starts with the selected format. Picking a card instead brings its particular layout into Marketing. Search by name or category, save a favourite on this device or use **My results** for earlier work. Review any model, provider and costs in the editor. Opening a template starts no job.

The description and media path transfer in the current viewer’s tab. The address contains the template ID and a time marker. A stale link, another viewer, expired brief, wrong template, unsupported file type or blocked storage cannot restore those words or media. Templates with their own text fields ask the author to clear any incompatible input before switching. For a campaign that needs no model, **Build a campaign** opens [the local review and export flow](ad-campaign.md).

## Side by side

The public marketing page (`/marketing-studio`) was compared with the local page at 1440 × 960 and 390 × 844. The public guide (`/creator-hub/help-center/tools/how-do-i-use-marketing-studio-to-create-video-ads`) describes the template, product and format flow. No restricted page, remote account or paid service was used.

The original studio page at `/marketing` had its own tool tabs, a docked editor, a five-column template grid and a phone section beginning around y418. The new public entry keeps the editor available and adds a separate 52 px header, central brief, category navigation and favourites. Both public and local headings start at y108. The template controls start at y505 on desktop and y556 on phone. The catalogue begins at x50 y567 on desktop with a 280 px left rail and four portrait columns. On phone that heading begins at x16 y608 with controls above a two-column grid.

The studio uses its own palette, type, brand, artwork, examples, categories and entry action. The local panel is immediately usable and links to the local campaign workflow. The public panel had an extra promotional area before the categories. Local filters follow the search box directly. The gallery shows procedural illustrations instead of any imported examples, sales claims or sponsored links. The signed-in service and model outputs were outside this comparison.

## Replay

Use a disposable illustrated owner installation. The local check adds one original PNG per viewport. It permits the studio’s in-process price estimate and blocks generation calls and outside requests. Set `CHROMIUM_PATH` when Playwright has no bundled browser. On a shared development installation, `FUOBE_DEV_REVIEW=1` ignores hot reloads during this replay.

```sh
node scripts/check-marketing-gallery.mjs --run 3451
node scripts/check-marketing-gallery.mjs
node_modules/.bin/vitest run tests/marketing-brief.test.ts tests/marketing-client.test.ts tests/marketing-catalog.test.ts --maxWorkers=1
```

The replay verifies the heading, controls, filters, favourite restoration, empty search, a local photo arriving in the editor with the typed brief, the results tab and the campaign link. The measurements and sixteen local screenshots are in `coverage/marketing-gallery`. The second command checks that evidence offline.

This uses the [Fuobe](https://github.com/workingprototype/Fuobe) (MIT) templates, procedural previews, media picker, viewer-scoped storage and favourites control. Additional template libraries would duplicate the real catalogue and picker. [Sharp](https://github.com/lovell/sharp) (Apache-2.0) produces an original fixed test drawing for the browser run.
