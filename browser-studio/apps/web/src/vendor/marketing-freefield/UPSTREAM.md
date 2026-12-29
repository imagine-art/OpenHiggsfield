# Product scenes for Marketing Studio

[neuregex/freefield](https://github.com/neuregex/freefield/tree/5d5545fa9cf3d77eaf7403250b759245873f2b04)
at commit `5d5545fa9cf3d77eaf7403250b759245873f2b04` is distributed under the [MIT license](LICENSE).

Copy the root license and the four app manifests in this directory from the
same paths at that revision. Apply `patch -p1 < wording.patch` here to restore
the studio labels, examples and directions. These changes are already applied.

The browser uses the upstream input and template engine. Copy the block
from `FileValue` through `applyInputs` in `server/runner.ts` with its two
registry imports. From `server/registry.ts`, take the types from `Bind`
through `Preset`, the `FILE_TYPES` set and `isFileInput`. Only the id, inputs
and optional presets fields of the server App type are needed.

[ProductDirections](../../features/studios/product-directions.tsx) renders
the editable fields. The runner resolves defaults, validates the choices
and applies the manifest's text bindings to the photo composer. A person
reviews and submits the resulting text using a studio image model.

Other apps, server, SDK, workflow graphs, examples, model packs and weights
are excluded. Model references in the manifests are unused metadata.
