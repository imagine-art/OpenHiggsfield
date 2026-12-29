# Moodboards

The `/moodboard` introduction opens the working `/moodboards` gallery or starts a private board via `/moodboards?create=1`. Select **Create moodboard**, add at least five pictures with a shared visual theme and name the board. A picture must be at least 256 px on both axes. Up to 80 distinct files can be added. The gallery also has curated looks with search and category filtering.

Select an image, then **Earlier** or **Later** to change its position. **Keep this order** leaves the pictures where you placed them. With that option off, the studio ranks by representative colors. Up to ten pictures guide a style and up to eight fill two 2 × 2 collages. A partial second collage borrows from the start. The first picture becomes the reference-only board’s cover.

The default **Save references only** option draws the collages locally and stores a board with no model or training job. From the options menu, **View references** shows the source pictures and downloadable collages. **Use in Image** selects this board in the Image composer. A later generation uses the engine selected there. The optional AI cover, rebuild and training controls can run models. Review those choices and any cost before use.

Drafts in the same viewer’s tab remember the name, uploaded Library references and ordering. The optional AI cover always starts off. Discarding a draft leaves Library uploads available. After an interrupted save, retry in the same dialog to reuse collages that have already been uploaded. Deleting a finished moodboard removes the board, while Library files remain separate.

## Review

We used the signed-out `/moodboard` and `/moodboards` addresses and the February 2026 product changelog for context. The singular address showed a loading indicator and the plural address returned 404 when checked at both widths. The signed-in layout was unavailable. The self-hosted studio accepts fewer source images than the ten mentioned in the public guide. It still recommends twenty or more.

| Route | 1440 × 960 | 390 × 844 |
| --- | --- | --- |
| `/moodboard` | Five original studies above the introduction and two links | Overlapping studies, balanced heading and stacked actions |
| `/moodboards` | Curated filters, five-column gallery and five-column picker | Two-column gallery, scrollable filters, three-column picker and full-width dialog controls |

The editor uses [Fuobe](https://github.com/workingprototype/Fuobe) for the existing color analysis, style selection and server record, [TanStack Query](https://github.com/TanStack/query) for requests and [Zod](https://github.com/colinhacks/zod) for validation. All three are MIT. We reviewed [dnd-kit](https://github.com/clauderic/dnd-kit) for reordering. Two move buttons work with touch, keyboard and pointer using the existing UI components, so no extra package was added.

## Replay

On a disposable owner build with original artwork, demo mode off and an isolated data directory, set `CHROMIUM_PATH` if necessary.

```sh
node scripts/check-moodboard-flow.mjs --run 3435
node scripts/check-moodboard-flow.mjs
node_modules/.bin/vitest run tests/moodboard*.test.ts tests/image-studios.test.ts tests/image-studios-api.test.ts tests/empty-state-sections.test.ts tests/record-pages.test.ts --maxWorkers=1
```

The browser script draws six PNG fixtures and an undersized picture. It checks gallery filtering, a failed list read, image rejection, removal, reordering, reload, an interrupted save, recovery, rename, downloads, Image handoff and board deletion. Its write allowlist accepts only the named uploads, a references-only board and changes to that same new record. Cleanup removes those QA uploads and their collages. The offline command reads the report and inspects the artifacts in `coverage/moodboards`. The 74 focused tests include cross-account rejection and verification that the references-only mode creates zero generation jobs. The AI cover and training actions were excluded from live checks.

The two browser passes saved 38 local screenshots and four 1024 × 1024 JPEG collages. Each downloaded file matched the stored bytes. In Image, the desktop chip and the phone settings sheet both identified the renamed board. No generation was queued.
