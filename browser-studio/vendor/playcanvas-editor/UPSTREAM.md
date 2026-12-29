# PlayCanvas Editor viewport

[playcanvas/editor](https://github.com/playcanvas/editor/tree/08d8f683b6919eeb5ffe27bdf78bf83d969fa814) at `08d8f683b6919eeb5ffe27bdf78bf83d969fa814` (MIT, see LICENSE). The upstream manifest pins [playcanvas](https://github.com/playcanvas/engine/tree/eac1b5db64e563c0d60cc756e2d1ab993d5d2769) 2.24.4 (MIT).

The embedded editor uses the viewport's complete transform controls, view cube, orbit, pan, fly, look, zoom, depth and focus controls, tap handling and object picking. The only shared utilities are Defer, frameLimiter and FORCE_PICK_TAG. The service worker, PlayCanvas project storage, account, analytics, code editor, game launcher, project assets and other panels are excluded. 3D Studio supplies its own local scene, history, media and file export.

To refresh, copy the corresponding paths from the pinned repository, keeping only frameLimiter from src/common/utils.ts and FORCE_PICK_TAG from src/core/constants.ts. Apply `patch -p1 < embed.patch` in this folder. The patch injects the host event bus per mount, makes imports relative, scopes input to the open scene, and disposes listeners and rendering resources on close. The package entry registers the modules in the host. No upstream build or server is required.
