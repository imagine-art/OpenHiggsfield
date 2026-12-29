# Media sources for the full studio

This inventory covers the [source edition](source-edition.md) made by `scripts/package-source.py`. It ships one original studio mark at seven paths, five small images in application code and twelve test images. **It ships no video clips, recorded voices, sound effects or music.** Import your own media in Library.

## App and connector icons

OpenHiggsfield contributors drew the clapperboard with a play triangle in [the app SVG](../src/app/icon.svg). Commit `8c9cd898` introduced these versions. All seven paths carry this design under [Apache-2.0](../LICENSE). The packager puts the 192-pixel studio icon at the connector path, replacing the checkout's connector artwork. The hashes cover the actual files in the archive.

| Archive path | Use | SHA-256 |
| --- | --- | --- |
| `src/app/icon.svg` | 64 × 64 SVG master | `fe763bcd2e20577fb06e5ec6352843f5b245e3176d92ffc496b072622aaefb74` |
| `src/app/apple-icon.png` | 180 × 180 home screen | `3b6f80be1a3b23c271a252a48ea34766872b54f9a2ad5ddbafdd679ce28723e6` |
| `src/app/favicon.ico` | 64 × 64 browser tab | `220e20a0ca3a67a5bea3717e4cf1b323f2163f33a1d04d4a6769a521e2972797` |
| `public/brand/fuobe-icon.svg` | Copy of the SVG master | `fe763bcd2e20577fb06e5ec6352843f5b245e3176d92ffc496b072622aaefb74` |
| `public/brand/fuobe-icon-192.png` | 192 × 192 app icon | `ac02227302da2058a3d083b63c6d5019c241c87ca5adf9e202eef2586e4a6ae8` |
| `public/brand/fuobe-icon-512.png` | 512 × 512 app icon | `2562f44c54c1e1364df2eb26f8a2fe71877cbfe065b4a7d9b620b1f0850fd773` |
| `integrations/fuobe-connect/assets/icon.png` | Copy of the 192 × 192 app icon | `ac02227302da2058a3d083b63c6d5019c241c87ca5adf9e202eef2586e4a6ae8` |

## Embedded images

All entries below come from the same paths in [Fuobe](https://github.com/workingprototype/Fuobe) revision `bad7364`, imported in `8614d155`. Each image was compared with that import. Copyright © 2026 workingprototype and the Fuobe contributors, [MIT](../licenses/Fuobe-MIT.txt). The two grain filters draw their texture in the browser. Hashes cover the complete encoded SVG data URL for those filters and the decoded image bytes for PNG, WebP and AVIF.

| Archive path | Use | SHA-256 |
| --- | --- | --- |
| `bin/lib/worker/picture.mjs` | 1 × 1 PNG for worker startup | `6b7fa434f92a8b80aab02d9bf1a12e49ffcae424e4013a1c4f68b67e3d2bbcd0` |
| `src/lib/av/dub.ts` | 64 × 64 black PNG for dubbing | `fd84b9c44463c39ce93c50affdeae49a153d5b1982bfaeb2b3536d83a2b629e7` |
| `src/components/live/live-demo.tsx` | 2 × 2 AVIF for browser support | `7d366ad7b3b35ed20ad2bf2be276d28aa2d8c21cc20c4e6a9fd38154b0b0da20` |
| `src/components/fashion/template-preview.tsx` | 140 × 140 SVG grain filter | `bb3d9cabd765642f34db710c854d6f4385570211794d0077d57ab22032c3eaff` |
| `src/components/photodump/covers.tsx` | 140 × 140 SVG grain filter | `bb3d9cabd765642f34db710c854d6f4385570211794d0077d57ab22032c3eaff` |
| `tests/e2e/library-flows.mjs` | 1 × 1 PNG for tests | `6b7fa434f92a8b80aab02d9bf1a12e49ffcae424e4013a1c4f68b67e3d2bbcd0` |
| `tests/e2e/worker.mjs` | 1 × 1 PNG for tests | `b1ff9c8ea3a780bad09b346c423d2d0e46815926879b18e841d928376a946640` |
| `tests/fal-training-queue-spec.test.ts` | 1 × 1 PNG for tests | `c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77` |
| `tests/h3max-look-enhance.test.ts` | 1 × 1 PNG for tests | `c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77` |
| `tests/helpers/fake-cloud.ts` | 1 × 1 PNG for tests | `c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77` |
| `tests/image-studios-api.test.ts` | 1 × 1 PNG for tests | `63ef318d96b5d0d0ceba6e04a4e622b1158335cdc67c49e27839132c6f655058` |
| `tests/influencer-api.test.ts` | 1 × 1 PNG for tests | `63ef318d96b5d0d0ceba6e04a4e622b1158335cdc67c49e27839132c6f655058` |
| `tests/layers-api.test.ts` | 1 × 1 PNG for tests | `6b7fa434f92a8b80aab02d9bf1a12e49ffcae424e4013a1c4f68b67e3d2bbcd0` |
| `tests/llm-hosted.test.ts` | 1 × 1 WebP for tests | `86be52bdb7547413cafb3ed175a806a798c65de98b40849e0b974c47d187de65` |
| `tests/llm-responses.test.ts` | 1 × 1 PNG for tests | `8cf8513dd0fb04730604640ba5a61a5277b0bb0f3f446b5047b7ad17438e0732` |
| `tests/route-drops-note.test.ts` | 1 × 1 PNG for tests | `c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77` |
| `tests/soul-id-runtime.test.ts` | 1 × 1 PNG for tests | `c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77` |

Some tests use a few dummy bytes labelled as media to exercise request validation. Those strings contain no playable recording or complete picture.

## Drawings and typography

The gallery draws original scenes using [cover-art.ts](../src/lib/cover-art.ts) and [product-art.ts](../src/lib/starters/product-art.ts), both under Apache-2.0. The generated SVGs illustrate tools and products. They carry no claim about model results. The UI also draws controls and diagrams in code. The [project notices](../NOTICE) and [credits](../CREDITS.md) describe the licences for that code and its dependencies.

The 23 local WOFF2 files retain the [17 family notices](../public/fonts/kinetic/licences) under the SIL Open Font License. The Glint rendering module has its [MIT notice](../licenses/glint-MIT.txt).

## Private material excluded from the archive

The private working tree and its history contain inherited pictures, example recordings and preview collections with unresolved rights. The [working tree review](media-review.md) records the collections and remaining questions. This inventory grants no permission to redistribute them.

The source package omits `public/previews`, `public/examples`, `public/samples`, `public/starters`, recorded tours, development media in `docs/media`, research captures, and local evidence in `coverage`. Paths to optional assets can still appear in source code. Uploads, model weights, runtime downloads, the browser edition and Git history stay outside the archive.

## Verify an existing package

Run `node scripts/check-studio-media.mjs` from the project directory to check the newest local source archive under `coverage`. To select a specific archive, pass its path as the only argument. Keep the matching `.sha256` file beside it. The check uses Python 3 and reads the archive without unpacking, rebuilding or contacting a service.

The check compares the archive checksum, icon bytes, literal image data and notice files with this inventory. It rejects extra media files and excluded collections. If a picture changes, review the source and licence before updating this list. Use the [source edition checks](source-edition.md#verify-what-ships) to verify the complete package and its reproducibility.
