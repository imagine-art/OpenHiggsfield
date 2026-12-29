# Marketing editor and Click to Ad

Open **Marketing Studio** and select a ready shoot to review its inputs. **Use template** creates a local brand, product and illustration, then opens the actual editor. Opening a second template for that product uses the same saved kit. In **Click to Ad** choose a product, inspect its details, then choose a style and presenter. **Custom script** accepts instructions specific to that product. The **Campaign** tool handles [local review and export](ad-campaign.md).

The direct Marketing editor keeps a draft in this viewer’s tab. It restores text, format, dimensions, batch size, duration and local file references. The model picker resolves again from the available installation. Starter, product and timed brief links keep their own inputs separate. Unfinished uploads and external previews are left out. Changing products clears instructions and temporary brand colors from the previous item. When a request fails, a retry action appears for products, kits or results. A removed product link offers a way back to selection.

## Review at 1440 × 960 and 390 × 844

The signed-out marketing address (`/marketing`) and link workflow address (`/marketing/click-to-ad`) returned 404 at both sizes. The related public gallery (`/marketing-studio`) and link tool (`/marketing-studio?tool=url-to-ad`) expose a central brief and search above templates. We compared these pages side by side in memory and used the workflow guide (`/creator-hub/help-center/tools/how-do-i-use-marketing-studio-to-create-video-ads`). The local [public gallery](marketing-gallery.md) follows that layout. The self-hosted editors add an owner workflow and separate starter pages. No signed-in visual match is claimed.

| Self-hosted path | Desktop | Phone |
| --- | --- | --- |
| `/marketing` | Templates and results below two ready shoots, with brief, settings and product in a docked editor | Stacked cards, sliding controls and docked inputs above bottom navigation |
| `/marketing/start/[id]` | Wide product art beside editable shoot inputs and scene details | Product art above the action, inputs and steps |
| `/marketing/click-to-ad` | Product picker, style and script choices, branded ending and video history | Scrolling product row with controls stacked vertically |
| `/marketing/click-to-ad/start/[id]` | Product preview and description alongside the handoff | Product preview above the instruction sequence |

Wide previews revealed that a square composition clipped the bottle cap and bag handle. The artwork now places the product fully within the central area shared by 2:1, 16:9 and square cards. [Sharp](https://github.com/lovell/sharp) (Apache-2.0) renders the same drawing to a 960 × 960 PNG on the user’s machine. Both drawings live in TypeScript and pass the packaging allowlist. All six Marketing, Click to Ad and Ads starter IDs use those two assets. They need neither bundled example photos nor a helper model. The runtime reuses [Fuobe](https://github.com/workingprototype/Fuobe) (MIT), [TanStack Query](https://github.com/TanStack/query) (MIT) and [Zod](https://github.com/colinhacks/zod) (MIT).

## Replay

Use the local illustrated production build with isolated owner storage and demo mode off. Set `CHROMIUM_PATH` when needed. The browser checks use the template actions and local estimates. They make no model request and never fetch a product website. The script removes its own new brand kits from the disposable installation.

```sh
node scripts/check-marketing-studio.mjs --run 3435
node scripts/check-marketing-studio.mjs
node_modules/.bin/vitest run tests/marketing-draft.test.ts tests/marketing-brief.test.ts tests/marketing-client.test.ts tests/marketing-catalog.test.ts tests/ad-script.test.ts tests/starters-catalog.test.ts tests/tab-rows.test.ts tests/instant-tabs.test.ts --maxWorkers=1
node_modules/.bin/vitest run tests/marketing-illustrated.test.ts tests/illustrated.test.ts tests/starters-catalog.test.ts tests/record-pages.test.ts --maxWorkers=1
```

The browser check covers both local templates on each path, three interrupted reads with retry, a missing product, the six-second square video draft and independent instructions for two products. It writes 32 screenshots and measurements under `coverage/marketing-editor`. The second command rechecks those records offline. The two focused test runs passed 117 and 27 tests respectively, with some overlap.
