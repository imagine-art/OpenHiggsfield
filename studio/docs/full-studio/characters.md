# Reusable characters

Open Elements and select **New element**. Name the character and give it a description, reference pictures or both. For a picture, confirm that you have permission to use it and the likeness of anyone shown. Wait for uploads to finish. This confirmation applies to the current set in its current order. It records the creator’s statement and the server time, and does not verify anyone’s identity.

Select the saved character to start a shot. A local character with pictures starts in Qwen Edit 2511. A description alone starts in Z-Image Turbo. The studio expands the @mention when preparing the job. The model determines how closely the output follows the reference. For a sequence you can also attach the saved character to a Cinema shot.

Choose **Edit**, replace or reorder pictures and confirm the new set before saving. Open **Reference history** to load a previous name, description and pictures for review. Saving makes a new version. The last ten changes remain available until you delete the character. Changing a name reserves the older handle so a draft cannot accidentally point to a different character. An edit based on a stale version receives a conflict message. A failed save keeps the form open.

The existing API accepts older clients. An unconfirmed import has no permission timestamp. The Elements dialog asks for permission on the next edit. Replacing the pictures without another explicit confirmation clears any previous timestamp. The library accounts for references in the archive when checking if an asset is still used. This history is local to the studio.

## Review and checks

At 1440 and 390 px, the public /elements address returned 404. No private screen was accessed. The workflow follows the public character guide (`/enterprise-help-center/platform/consistent-characters-products`) and reference workflow (`/creator-hub/help-center/ai-models/how-do-i-use-seedance`). The contact sheet, confirmation, revision picker and cross-tab recovery are local studio controls. The mobile toolbar originally covered longer names. It now shortens the heading while retaining its full accessible text and wraps long words above the composer.

The character editor uses the [Fuobe](https://github.com/workingprototype/Fuobe) record and composer and [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) transactions. Both use MIT. Ordered reference snapshots fit the bounded file list and reuse existing files. A JSON patch library would also need to retain earlier files and manage aliases.

Use a private studio with open mode and demo off. Run `node scripts/check-character-history.mjs --run PORT` with local Chrome set in `CHROMIUM_PATH`. The browser uploads two original drawings, tests the confirmation and a failed save, renames and restores, compares downloaded bytes and opens the restored character in the composer. It blocks generation requests and removes the temporary character. Running without arguments verifies the saved evidence.

Run `vitest run tests/character-history.test.ts tests/elements.test.ts tests/library.test.ts tests/canvas-api.test.ts` for alias resolution in an edit request, saved boards, version conflicts, bounded history and asset retention. These checks use temporary local storage. The browser check does not run a paid service, train an identity or render a new photograph.

## Design from words

At the bottom of Elements, open **Design from words**. Pick a character, location, prop or style. Edit the suggested description and name, or add your own reference pictures. Save to keep the result. The four suggestions use original text and drawn covers. They also work in the source edition without recorded examples. Removed legacy example URLs return to Elements.

Run `node scripts/check-element-designs.mjs --run PORT` in a disposable open studio to test all four links, saving a description-only character, reloading, closing the other drafts and rejecting unknown starter addresses. It checks both widths and deletes only its own temporary characters. The recorded review is under `coverage/element-designs`.
