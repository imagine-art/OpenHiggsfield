# Library recovery and search

In **Library**, use the tabs to switch between results, uploaded files and Trash. **View options** changes the layout. The selected tab, search and filters are in the address and the layout is kept in this browser. Open an item to view it. **Back** returns to the same list and search.

**Uploads** searches filenames in the whole library before paging. The earlier browser search only checked the loaded files, so an older upload could be missed and the control for loading more would disappear. The new query handles accents, mixed case, decomposed filenames and literal percent signs and underscores. An upload opened from a direct link can be outside the current results. Its exact ID is looked up through the same viewer-scoped list.

**Try again** repeats a failed read. Results that already loaded stay available. An interrupted request for an older page no longer keeps retrying when it scrolls into view. For an unavailable item or deleted folder, **Back to Library** clears the broken part of the address. An interrupted lookup preserves the link and offers a separate retry.

## Screen and access review

The public Library address (`/library`) redirects signed-out visitors to a different workspace. There was no accessible signed-in Library to measure, and no sign-in was attempted. The account guide and the existing studio’s own saved-work flows informed the review. No signed-in visual equivalence is claimed.

At 1440 × 960 the search, selection and view controls share the title row. Results use several columns. At 390 × 844 the controls move below the title, sections scroll sideways, cards use two columns and the viewer fills the viewport. Both widths show a single-row list option. Recovery messages use the space above the current results and wrap on the phone. Screenshots contain only local test artwork and studio controls.

## Reproduce

Use an isolated, illustrated local installation with owner access and no password. Set `CHROMIUM_PATH` if Playwright has no installed browser. The replay adds one original drawing per width and deletes only that upload after the check. It interrupts read requests from that browser and then lets the real reads resume. It never signs in or starts a model job.

```sh
node scripts/check-library-recovery.mjs --run 3435
node scripts/check-library-recovery.mjs
node_modules/.bin/vitest run tests/library*.test.ts tests/instant-tabs.test.ts tests/swipe.test.ts tests/tab-rows.test.ts tests/hydration-guard.test.ts tests/inert-controls.test.ts --maxWorkers=1
```

The replay covers tab keyboard navigation, uploads search, list layout after reload, viewer and browser Back, a filename with no matches, unavailable item and folder links, Trash and interrupted reads of uploads, a direct item, folders and results. The offline command checks `coverage/library-recovery/checks.json` and twenty-eight local screenshots. The temporary database tests include a matching file beyond the initial 100 uploads and files owned by separate accounts. Account boundaries were tested without using a live account. The separate `scripts/check-cinema-history.mjs` covers take comparison, recovering input media, downloads, favourites and editing handoffs.

The implementation reuses [Fuobe](https://github.com/workingprototype/Fuobe) (MIT) and [TanStack Query](https://github.com/TanStack/query) (MIT) for the list, paging, retry state and request cancellation. [Uppy](https://github.com/transloadit/uppy) (MIT) was considered for upload management. The issue here concerned finding already saved work, so the existing uploader remains in place.
