# Read-only result links

A result link exposes the selected output. The prompt stays hidden unless its owner enables it. Replacing the link invalidates the previous page and its file. Revoking the replacement makes both unavailable. A forwarded listener and the terminal `/s/gone` URL return the unavailable response directly to avoid rewriting that URL back into the proxy. Private share links have no public reference page to compare.

The check uses [Fuobe](https://github.com/workingprototype/Fuobe) share permissions, reader and keyboard lightbox. We checked [PhotoSwipe](https://github.com/dimsemenov/PhotoSwipe), which supports image galleries. The existing reader already handles token-scoped downloads, media types, keyboard focus and prompt visibility.

On an isolated local installation the test records a small colour chart made in the browser as a local grade. This is a test fixture. It does not represent a model output. The checks verify the full-sized preview, lightbox, keyboard dismissal and focus return, downloadable PNG bytes, initially hidden prompt, visible prompt after a change, renewed address, rejected old page and file, revoked replacement and direct expired-link view. The script deletes the temporary link, result and test upload. It never contacts a public host or sends a link.

| Viewport | Findings |
| --- | --- |
| 390 × 844 | The long header action pushed the document to 425 px. The short Open studio action restores a 390 px document. The full action is available in the footer. |
| 1440 × 900 | The reader and header share the 1200 px content limit. The full header action fits. |
| Both | Four 404 responses per viewport cover the old page, old file, revoked page and revoked file. All seven screens per width stay within the viewport. |

The first command is for a disposable local installation only. The second validates the saved measurements and image digests without a server.

```sh
CHROMIUM_PATH=/path/to/chrome node scripts/check-result-share.mjs --disposable 3435
node scripts/check-result-share.mjs
node_modules/.bin/vitest run tests/share-links.test.ts tests/share-recreate.test.ts tests/share-sheet.test.ts --maxWorkers=1
```
