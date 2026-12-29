# Fashion and photo sets

## Fashion shoot

Open **Fashion shoot** and select a template. Use **Continue**, then choose a saved character or open **New character** to add photos you have permission to use. After generating the base shots, pick one to dress. Upload a garment and choose a try-on model. Review the outfit before requesting a full set. A reset offers **Undo**.

The studio keeps the selected template, character, finished uploads and job IDs in this browser. Reloading skips an interrupted upload and resumes at a reachable step. Changing the template resets dependent photo choices. The studio clears saved work when someone else signs in. A private browser that rejects storage can keep changes only while the page stays open.

## Photo sets

Open **Photo sets**, search packs or filter by type, and choose **Use this pack**. Select a selfie or character. Review the crop, model, price and number of shots. A pack can request several outputs. Changing the inputs and reloading in the same tab keeps the draft. A link to a different tab opens the requested tab. If a saved pack is gone, select a replacement.

## Screen review

The public addresses `/fashion-factory` and `/photodump` resolve to `/ai/image` in a signed-out browser at both widths. The centered public message and its 52 px navigation do not reveal the private forms. The local owner goes directly to the studio. The step order follows the public workflow guides. There is no verified visual comparison to a signed-in account.

| Screen | 1440 px | 390 px |
| --- | --- | --- |
| Fashion | Three template columns, five steps and selected card action | Two columns with preview controls, scrolling steps and a reachable continue button |
| Photo sets | Five pack columns, search beside tabs and a separate options column after selection | Two columns, search on its own row and controls below the subject |

The browser checks use a locally drawn test card. They interrupt the first upload, retry, verify bytes from the private Library and check removal. Fashion covers required character selection and reset undo. Photo sets covers the two subject modes, empty search, selected pack, crop and attachment recovery. A separate suite checks the generation requests and step transitions. No paid service or generation is involved.

```sh
node scripts/check-photo-sets.mjs fashion-factory
node scripts/check-photo-sets.mjs photodump
node_modules/.bin/vitest run tests/{set-recovery,viewer-storage,photo-apps-ask-first,account-photo-apps,studio-drafts,image-studios}.test.ts --maxWorkers=2
```

To recapture, append `--run 3435` to either browser command with an isolated, local, non-demo owner instance running on port 3435. Use the original geometric test card created by the region edit check. Screenshots and review records are private local evidence under `coverage/review-*`.
