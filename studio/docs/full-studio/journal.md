# Studio journal

Go to `/blog` or choose **Studio journal** below the starting ideas on the Image, Video or Edit introduction. Move through five featured exercises, search by words, filter by topic or clear both filters. Each exercise offers an example, a practical step, a link to the tool and a way to review the result. You choose when to run a model.

The public archive review covered the index and forty linked entries. Their public titles and addresses are deliberately absent from this source edition. The entries in `src/components/journal/notes.ts` follow the review order and have their own addresses, written exercises and artwork. The reading column is 720 px wide on the desktop and 350 px at the 390 px review size. The title reserve varies by page, so the cover stays in place when a shorter heading fits on fewer lines. We use the studio navigation, free illustrations and topic navigation in place of external accounts and promotional actions.

The browser check uses the indexed measurements and opens both sizes of every page. It validates the index title and featured link, exercises the carousel and filters including an empty result and clears the search. For every article it checks the title bounds, the target studio response and a next exercise link. The side-by-side reviews use numeric measurements at left, the render at right. Body copy and artwork differ.

Use `node scripts/check-reading-routes.mjs journal --run PORT LIST` on the isolated studio with the local checklist path. Run `node scripts/check-reading-routes.mjs journal` to validate the saved evidence.
