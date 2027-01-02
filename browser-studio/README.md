# OpenHiggsfield browser studio

This npm workspace contains the React app, its local development helper and the packages that power the editors. You can [try the sample edit](../docs/getting-started.md) without a model or API key.

[Open the studio](https://imagine-art.github.io/OpenHiggsfield/) · [Tool guides](../docs/tools/README.md) · [Screen gallery](https://imagine-art.github.io/OpenHiggsfield/screen-guide/) · [Contribute](../CONTRIBUTING.md)

## Run locally from source

Use Node.js 24 and npm. Keep the full checkout together. The web build reads the Colab notebook and licences from the neighbouring `runtime/` and `licenses/` directories.

```sh
git clone https://github.com/imagine-art/OpenHiggsfield.git
cd OpenHiggsfield/browser-studio
npm ci --ignore-scripts
npm run dev
```

Open [localhost:5187](http://localhost:5187/) for live updates. The [web helper](../docs/api.md#web-helper) runs alongside Vite on port 4747. Press Ctrl+C to stop both. For a local preview of the production build, run `npm start` and open [localhost:4747](http://localhost:4747/).

Each address has its own browser storage. [Save an editable project](../docs/tools/projects.md) before switching hosts, ports or browser profiles.

## Find the code

| Task | Start here |
| --- | --- |
| Add a screen | Register a lazy import in [features.ts](apps/web/src/features.ts) and put the component in [features/](apps/web/src/features/). |
| Change editing or saving | Trace the [timeline, Library and workflow logic](packages/studio-core/src/) and the [editor renderer](apps/web/src/kit/edit-renderer/). |
| Add a model | Start with the [shared contracts](packages/contracts/src/) and [provider adapters](packages/providers/src/adapters/). |
| Work on browser inference | See the [on-device package](packages/on-device/src/) and [third-party notices](THIRD-PARTY-NOTICES.md). |
| Debug a connection | Check the [web helper](apps/runner/src/) or the separate [desktop runner](../runtime/README.md) for the connection you use. |

See [Studio tools](docs/studio-tools.md) for implementation details, file formats and collaboration.

## Set up generation

Choose **Get started** or open **Sources**.

- **Use API** compares example prices for the same image or video. Choose a provider and select **Test and connect**. Compatible tools share the connection. [ImagineArt setup](../docs/provider.md#use-imagineart-for-images-and-video) keeps the key in the local helper.
- **Run on your own GPU** checks for a compatible model. If needed, copy the [setup command](../runtime/README.md#automatic-setup) and run it from the repository root. Review the download size and licence first.

For Agent, Improve prompt, Canvas writing steps and Playables, open **Use API → Text provider & API key**. For tools that work without a provider, choose **Advanced → Use browser tools**. Some browser tools download model files on first use.

## Verification and limits

Run these commands from `browser-studio/`.

| Command | Purpose |
| --- | --- |
| `npm run check` | Check types, package boundaries, generated notices and the tool list. Run app and helper tests and build the site. |
| `npm run test:rooms` | Check that peers in one room sync and separate rooms stay isolated. |
| `npm run build` | Write the static site to `apps/web/dist/` for [self-hosting](../docs/self-hosting.md#publish-to-a-static-host). |

The automated checks use simulated model responses. A successful run leaves real GPU availability, output quality and provider billing unverified.
