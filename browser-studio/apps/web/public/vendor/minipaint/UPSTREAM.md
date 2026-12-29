# Layer editor

[miniPaint](https://github.com/viliusle/miniPaint/tree/e5aa8781fd2f9cb043ab9541ca60b6dfdea48eab) at `e5aa8781fd2f9cb043ab9541ca60b6dfdea48eab`, MIT. See LICENSE, the notices next to each asset and the dependency notices. Inter comes from the studio's @fontsource-variable/inter package under the SIL Open Font License.

The studio loads this directory when someone opens the layer editor from Edit image or Layers. The iframe API and the studio draft and Library connections live in `apps/web/src/kit/layer-editor.tsx`. Browser drafts include the project, active layer, selection, zoom, position and tool. Portable JSON contains the editor's own document data. Undo history lasts for the open session.

The studio still handles masked model edits, cutouts, object lifting and OpenRaster import and export. Its old drafts remain editable there. A copy sent to the layer editor retains layer order, masks, scale, position, opacity, visibility and background. The original lettering and colour settings stay editable in the source project. The copy uses their rendered pixels.

Copy the upstream production JavaScript and licence notices from dist to assets except the AI chunks 273 and 617. Include the AVIF codec 4d9c0a1afef994fa383f.wasm, images/icons, src/js/libs/gifjs/gif.worker.js and MIT-LICENSE.txt as LICENSE. Leave out model files, ONNX Runtime, maps, sample media, logos, tests, build tools and development sources.

Run `python3 offline.patch /path/to/pinned/source` from this folder to copy the patched production entry and frame. The patch replaces the GPL AlertifyJS JavaScript and CSS modules with local status messages. It also removes embedded keys, web search, remote fonts, model tools, outbound links, sample and brand controls. It keeps the classic removal brush, delegates popup events to popup.js and uses the local studio.css theme. The frame restricts network requests to its own origin.
