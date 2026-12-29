# Next tasks

1. **C-07.** `checkMedia` in `apps/web/src/kit/media.ts` rejects only SVG, while `studio-core` `bundle.ts` and `edit-bundle.ts` accept only png, jpeg, webp, avif, gif, mp4, webm and quicktime. Reproduce with a BMP through an edit and a film project; search upstream; then either convert on the way in or refuse with a clear message. `edit-bundle.ts` is also changed by C-04, so expect a merge with PR #49.
2. **C-08.** Reproduce: open a storyboard, restore a backup in replace mode, edit in the old tab. If it overwrites, write a fresh revision mark during restore (PR #49 branch).
3. Look for new candidates in the on-device package, scenes, the runner and `studio/`. Check open PRs first; several touch `apps/storyboard`.
4. Check PR #49 for review comments and CI results (the page was rate limited last time).
