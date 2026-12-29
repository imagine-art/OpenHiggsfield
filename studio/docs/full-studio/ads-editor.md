# Ads Studio and Ad Multiplier

Open **Ads Studio** and choose a ready brand. **Use template** saves its product, brand and illustration on the local server. Choose the number of ads per item, review the kit and open **Review a campaign** for [local campaign export](ad-campaign.md). Switch to **Ad Multiplier** to upload a short reference ad. Select the opening line or call to action to change and enter the replacement text. **Replace** removes the clip from the draft.

Each brand has its own selection and counts in this viewer’s tab. Changing between kit, products and ads records the current step in browser history. A refresh in Ad Multiplier restores a local clip, trim range, prompt, rewrite choices, text, quality and version count. It leaves external URLs and uploads in progress out of the draft. Rendering new versions requires an available engine.

## Screen review at 1440 × 960 and 390 × 844

We compared both sizes side by side in memory. The signed-out Ads address (`/ads`) redirected to Marketing Studio (`/marketing-studio`), where the central input sits over a gradient, filters and a multi-column template gallery. The phone version moves the filters below the main controls. The self-hosted [gallery](marketing-gallery.md) has its own route. The public Multiplier address (`/ads/multiplier`) returned 404 at both sizes. We checked the workflow guide (`/creator-hub/help-center/tools/how-do-i-use-ads-studio`) for the brand and product flow. No private brand pages were opened and no signed-in comparison is claimed.

| Local route | Desktop | Phone |
| --- | --- | --- |
| `/ads` | Website input, option for manual setup, local campaign entry and two ready brands | Full-width input and actions above stacked product previews |
| `/ads/start/[id]` | Wide brand artwork beside instructions and inputs | Artwork above the action and inputs, with cap and handle visible on the two cards |
| `/ads/[brandId]` | Brand switcher, steps and product cards with count controls | Steps over a single column of inputs with an accessible product count |
| `/ads/multiplier` | Clip and trimmer next to rewrite, image and output controls | Clip and trimmer above the editable settings |

The implementation uses the existing [Fuobe](https://github.com/workingprototype/Fuobe) studio, [TanStack Query](https://github.com/TanStack/query) and [Zod](https://github.com/colinhacks/zod) (MIT). [Sharp](https://github.com/lovell/sharp) (Apache-2.0) renders the original product illustrations.

## Replay

Use a disposable illustrated owner build with demo mode off and the two locally exported five-second silent MP4 files from the [campaign check](ad-campaign.md) in `coverage/ad-campaign`. Set `CHROMIUM_PATH` when needed.

```sh
node scripts/check-ads-studio.mjs --run 3435
node scripts/check-ads-studio.mjs
node_modules/.bin/vitest run tests/ads-draft.test.ts tests/marketing-client.test.ts tests/marketing-catalog.test.ts tests/marketing-fixes.test.ts tests/brand-row.test.ts tests/ad-script.test.ts tests/marketing-illustrated.test.ts tests/record-pages.test.ts --maxWorkers=1
```

At each size, the browser opened both ready brands, inspected their 960 × 960 PNGs and changed the first product from four ads to five. Going back restored five. The second brand still had four. The campaign opened with the selected brand. The clip reached the trimmer, and both rewritten texts and the two-version setting survived a refresh. Interrupting the brand list, brand details, ad list and multiplier results produced four recoverable errors. The check retried each read, removed the new upload and cleaned up its own kits. It saved 32 local screenshots and a report in `coverage/ads-editor`. The second command verified that report offline. All 74 focused tests passed. No external product lookup, ad generation or publishing was performed.
