# Third-party notices

OpenHiggsfield's own code is released under the [Apache License 2.0](LICENSE).
The projects, fonts, data and models used by the studio retain their own
licences. This index points to the original notices and licence texts.

## Browser studio

The [browser credits](browser-studio/THIRD-PARTY-NOTICES.md) list adapted
projects, npm packages, fonts and optional downloads. They describe how the
studio uses each adapted project, from camera presets to speech synthesis.
The built site includes [the full notices](browser-studio/apps/web/public/third-party-notices.txt)
as `third-party-notices.txt`.

The [licences directory](browser-studio/licenses) holds the source texts for
adapted work. Two on-device components also carry notices beside their code.

| Component | Files |
| --- | --- |
| massless | [MIT licence](browser-studio/packages/on-device/src/vendor/massless/LICENSE) |
| mini-pixel-art | [MIT licence](browser-studio/packages/on-device/src/vendor/pixel/LICENSE.txt), [model and training data notice](browser-studio/packages/on-device/src/vendor/pixel/NOTICE.txt), [massless licence](browser-studio/packages/on-device/src/vendor/pixel/LICENSE-massless.txt) |

## Editor and tool sources

The source notes below identify the revisions and files used by the studio.
For tools installed on first use, the [module catalog](browser-studio/apps/runner/src/module-catalog.ts)
records the pinned commits and paths.
The [web feature sources](browser-studio/apps/web/src/vendor/) also include
licence and provenance files for individual components.

| Project | Source notes | Licence |
| --- | --- | --- |
| Freecut | [Multitrack editor](browser-studio/vendor/freecut/UPSTREAM.md) | [MIT](browser-studio/vendor/freecut/LICENSE) |
| PlayCanvas Editor | [3D viewport](browser-studio/vendor/playcanvas-editor/UPSTREAM.md) | [MIT](browser-studio/vendor/playcanvas-editor/LICENSE) |
| Chatterbox | [Speech synthesis](browser-studio/vendor/chatterbox/UPSTREAM.md) | [MIT](browser-studio/vendor/chatterbox/LICENSE) and [Apache 2.0](browser-studio/vendor/chatterbox/LICENSE-Apache-2.0) |
| Masis Dub | [Dubbing](browser-studio/vendor/masis-dub/UPSTREAM.md) | [Apache 2.0](browser-studio/vendor/masis-dub/LICENSE) and [notice](browser-studio/vendor/masis-dub/NOTICE) |
| MuseTalk | [Lip sync](browser-studio/vendor/musetalk/UPSTREAM.md) | [MIT](browser-studio/vendor/musetalk/LICENSE) and [notice](browser-studio/vendor/musetalk/NOTICE) |
| AI YouTube Shorts Generator | [Clip selection](browser-studio/vendor/shorts/UPSTREAM.md) | [MIT](browser-studio/vendor/shorts/LICENSE) |
| MoneyPrinterTurbo | [Narrated videos](browser-studio/vendor/turbo/UPSTREAM.md) | [MIT](browser-studio/vendor/turbo/LICENSE) |

## Local runtime and notebook

| Component | Where to find the notices |
| --- | --- |
| Z-Image and Wan workflows adapted from Fuobe | [Workflow notes](runtime/workflows/README.md) and [MIT licence](runtime/workflows/LICENSE-Fuobe.txt) |
| image-size, used to read image dimensions for masked edits | [MIT licence](runtime/workflows/LICENSE-image-size.txt) |
| [Colab notebook](runtime/Studio-Colab.ipynb) | [Attribution](runtime/NOTICE-colab.txt), [Apache 2.0 text](runtime/LICENSE-colab.txt) and [Fuobe MIT licence](licenses/Fuobe-MIT.txt) |
| Node.js in the desktop download | The [packager](runtime/portable.py) copies the licence from the Node.js distribution into `NODE-LICENSE.txt` at the root of the archive. |
| Runtime npm packages | The [runtime lockfile](runtime/package-lock.json) records versions and licence identifiers. Package files, including the notices they supply, ship under `runtime/node_modules/` in the archive. |

## Optional models

Check the terms for the exact model files you use. The [browser workflow
list](browser-studio/packages/providers/src/workflows/weights.json) pairs file
names with source pages and licence information. For launcher downloads, see
the [image workflow notes](runtime/workflows/README.md) and [video model
sources](runtime/workflows/VIDEO.md).

## Updating browser credits

For copied or adapted work, update [`borrowed.json`](browser-studio/scripts/borrowed.json)
and add the corresponding licence text in [`browser-studio/licenses/`](browser-studio/licenses).
With the workspace dependencies installed, run `npm run notices` in
`browser-studio/` to regenerate both browser files. The [generator](browser-studio/scripts/notices.mjs)
also reads the npm dependency tree. Use `npm run notices -- --check` to compare
the generated contents with the checked-in copies without rewriting them.
