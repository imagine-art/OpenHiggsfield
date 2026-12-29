# Contributing to OpenHiggsfield

Good first contributions include a clearer setup step, a reproducible export problem, or a keyboard fix for a tool you use. [Search existing issues](https://github.com/imagine-art/OpenHiggsfield/issues) before opening a new one. For a larger change, describe the workflow you want to improve so others can help with the design.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). [Report vulnerabilities privately](SECURITY.md).

## Run the studio

Use Git, Node.js 24, and npm. If you plan to submit changes, [fork the repository](https://github.com/imagine-art/OpenHiggsfield/fork) and use your fork's URL in the first command. Keep the full checkout together. The web build reads the notebook and licenses from outside `browser-studio/`.

```sh
git clone https://github.com/imagine-art/OpenHiggsfield.git
cd OpenHiggsfield/browser-studio
npm ci --ignore-scripts
npm run dev
```

Open [localhost:5187](http://localhost:5187) for live updates. The command also starts the development helper on port 4747. Try [the sample edit](docs/getting-started.md) without a key or model. To work on local generation, follow the [separate runner setup](runtime/README.md#pair-once-per-session). Stop the development server and helper with Ctrl+C.

## Find the right files

| Area | Start here |
| --- | --- |
| React pages and navigation | [Web app](browser-studio/apps/web/src) and [feature registry](browser-studio/apps/web/src/features.ts) |
| Projects, Library, timeline, and queued jobs | [Studio core](browser-studio/packages/studio-core/src) |
| Shared types and provider connections | [Contracts](browser-studio/packages/contracts/src) and [providers](browser-studio/packages/providers/src) |
| Browser media processing | [On-device tools](browser-studio/packages/on-device/src) |
| Development helper | [Browser runner](browser-studio/apps/runner/src) |
| Desktop launcher, local models, and server adapters | [Runtime](runtime/) |
| User guides | [Manual](docs/README.md) |

## Add a model

1. [Describe the model](https://github.com/imagine-art/OpenHiggsfield/issues/new?template=model.yml). Link the model card or API reference. Include the weight license, required hardware, download size, or provider charges as applicable.
2. Find the matching [provider adapter](browser-studio/packages/providers/src/adapters). Expose the supported inputs and output through [`ModelSpec`](browser-studio/packages/contracts/src/model.ts). If a service publishes its own schema, reuse [the field mapping](browser-studio/packages/providers/src/spec.ts). For a new source, implement [`Provider`](browser-studio/packages/contracts/src/provider.ts) and register it in [`PROVIDERS`](browser-studio/packages/providers/src/index.ts).
3. For a downloadable ComfyUI pack, follow the [Z-Image workflow](runtime/workflows/README.md). Pin each file's revision, byte length, and SHA-256. Connect the workflow to [model selection](runtime/models.mjs) and the [device adapter](browser-studio/packages/providers/src/adapters/device.ts).
4. Show what leaves the device and ask before a download or paid submission. Check cancellation, missing credentials, interrupted jobs, and saving the result. Use fixtures when a real request would spend credits.

## Add a module

**A studio page** goes in `browser-studio/apps/web/src/features/<tool>/index.tsx`. Export a default React component and add a lazy entry in [`features.ts`](browser-studio/apps/web/src/features.ts). Put shared controls in `kit/` and reusable logic in the appropriate package. Keep feature folders independent of each other.

**An existing editor or tool** can use a pinned package or a source snapshot in [`browser-studio/vendor/`](browser-studio/vendor/). For a snapshot, include its licence and an `UPSTREAM.md` recording the repository, commit and files retained. Keep integration code in an adapter, as in [Freecut](browser-studio/vendor/freecut/UPSTREAM.md). Reopen an existing project and check the media, undo history and exported result when changing an editor.

**A runner adapter** goes in [`runtime/adapters/`](runtime/adapters/). Declare its ID, contract, version, and methods in line with the [module guide](docs/runner-modules.md). Register it with a static import in [`runtime/modules.mjs`](runtime/modules.mjs) and connect the calling route. Only trusted local code should select a module.

**A Python tool for the Node helper** needs a [catalog entry](browser-studio/apps/runner/src/module-catalog.ts) with a pinned commit, Python version and list of source files. Keep provider credentials out of project files. Connect the [adapter](browser-studio/apps/runner/src/modules) through [module jobs](browser-studio/apps/runner/src/module-jobs.ts) so the studio can show installation progress, stop a job and collect its results.

## Check and submit

Run the checks for the area you changed. These commands start at the repository root after the browser dependencies are installed.

```sh
# Browser workspace, including its helper
npm run check --prefix browser-studio

# Desktop runner
npm ci --ignore-scripts --prefix runtime
npm test --prefix runtime
```

For documentation, check the links and steps you edited. For an editor change, try saving, reopening, and exporting a small project. If you add a dependency, include its lockfile and license notices.

Open a focused pull request from a branch on your fork. Explain the result, how to reproduce it, and which checks you ran or skipped. Use sample media for screenshots. Remove credentials, private prompts, and local file paths.
