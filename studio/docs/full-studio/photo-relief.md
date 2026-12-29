# Image to 3D

Open `/image-to-3d` and choose **Photo relief**. A PNG, JPEG or WebP becomes a solid plate with height based on brightness. Change the size or relief depth, reverse the raised areas, rotate the preview and download the mesh. This local technique makes a raised surface. The model-based tools on the main screen handle inferred object geometry and hidden views.

The print files are in millimetres with the 2 mm back at the bottom. The GLB is in metres and centred for viewing. Only settings persist across sessions. The browser checks the file type and dimensions, caps the source at 64 megapixels, and samples at most 160 points along the longer side. A bad picture leaves the user free to choose another. No upload is needed.

The studio reuses [Fuobe](https://github.com/workingprototype/Fuobe) print and viewer modules (MIT), [three.js](https://github.com/mrdoob/three.js) geometry and GLTFExporter (MIT), and [model-viewer](https://github.com/google/model-viewer) (Apache-2.0). A custom indexed grid connects the surface to a matching base, including transparent edges. This keeps consistent scale and winding for all three exporters.

The public `/image-to-3d` path returned a 404 at both widths. The five creation choices and viewer follow the public 3D guide described in our notes. The local relief dialog is an additional workflow.

The browser review uses a 64 × 48 drawing made on a local canvas. After inverting and adjusting the surface it verifies all three downloads contain 12,284 triangles, checks the GLB and STL bounds (100 × 75 × 9 mm), and checks the 3MF unit and vertex count. It reopens the Splat link and the dialog, verifies settings return without the photo, and tests reset. All external requests, file uploads and generation submissions are blocked. Only the local open-model price preview is allowed.

Run `node scripts/check-photo-relief.mjs` for the local evidence in `coverage/studio-image-to-3d`, including the binary exports. To refresh it, set CHROMIUM_PATH and append `--disposable 3435` against an isolated open-model installation. Run `node_modules/.bin/vitest run tests/photo-relief.test.ts tests/model3d.test.ts tests/model3d-advanced.test.ts tests/model3d-finish.test.ts tests/model3d-card-row.test.ts --maxWorkers=1` for mesh, import, model controls, result handling and print tests.

| Width | Dialog | Verified controls |
| --- | --- | --- |
| 390 | x16, 358 wide | Five input choices wrapping over two rows. The panel stacks preview above dimensions and exports. |
| 1440 | x350, 740 wide | Five choices on one row. The preview and controls sit side by side. |
