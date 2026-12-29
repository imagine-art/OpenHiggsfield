<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/studio-dark.webp">
    <img src="docs/brand/studio-light.webp" width="100%" alt="OpenHiggsfield">
  </picture>
</h1>

<p align="center">Plan shots, edit photos and cut video in ImagineArt’s open-source browser studio.</p>

<p align="center">
  <a href="https://github.com/imagine-art/OpenHiggsfield/actions/workflows/pages.yml"><img alt="Pages build" src="https://img.shields.io/github/actions/workflow/status/imagine-art/OpenHiggsfield/pages.yml?branch=main&amp;label=pages%20build"></a>
  <a href="https://github.com/imagine-art/OpenHiggsfield/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/imagine-art/OpenHiggsfield?color=d1fe17"></a>
  <a href="LICENSE"><img alt="Apache 2.0 licence" src="https://img.shields.io/badge/licence-Apache_2.0-d1fe17"></a>
  <a href="https://discord.gg/ETFn9MzWvG"><img alt="Join the Discord" src="https://img.shields.io/badge/Discord-Join-5865F2?logo=discord&amp;logoColor=white"></a>
</p>

<p align="center">
  <strong><a href="https://imagine-art.github.io/OpenHiggsfield/">Open the studio</a> &nbsp; · &nbsp; <a href="https://github.com/imagine-art/OpenHiggsfield/releases/latest">Download</a> &nbsp; · &nbsp; <a href="docs/">Docs</a></strong>
</p>

[![Editing Room with a sample car clip and controls for colour, focus and camera motion](docs/screens/preview/editing-room-tool-moments-1440.jpg)](https://imagine-art.github.io/OpenHiggsfield/#/editing-room?tool=moments)

## What you can make

| [![Film references in Cinema Studio](docs/screens/preview/cinema-1440.jpg)](https://imagine-art.github.io/OpenHiggsfield/#/cinema) | [![Camera path and strength controls beside a still](docs/screens/preview/motion-1440.jpg)](https://imagine-art.github.io/OpenHiggsfield/#/motion) |
| --- | --- |
| [**Short films**](https://imagine-art.github.io/OpenHiggsfield/#/cinema) · Plan a scene shot by shot. | [**Moving photos**](https://imagine-art.github.io/OpenHiggsfield/#/motion) · Add a slow push into a still. |
| [![A portrait crop over a wide video frame](docs/screens/preview/reframe-1440.jpg)](https://imagine-art.github.io/OpenHiggsfield/#/reframe) | [![Title and animation controls in Motion Design](docs/screens/preview/motion-design-1440.jpg)](https://imagine-art.github.io/OpenHiggsfield/#/motion-design) |
| [**Vertical clips**](https://imagine-art.github.io/OpenHiggsfield/#/reframe) · Crop a wide shot for a phone. | [**Animated titles**](https://imagine-art.github.io/OpenHiggsfield/#/motion-design) · Make a title or logo move. |

## Quick start

[Open Moments](https://imagine-art.github.io/OpenHiggsfield/#/editing-room?tool=moments) and choose **Use sample** on an empty timeline. Drag the ends of an effect to change its timing. Compare **Original** and **Edited**, then choose **Export** to save the movie.

Your library stays in this browser. [Save an editable copy](docs/tools/projects.md) before clearing site data or switching computers. You can also [try an example project](examples/README.md).

| Where you work | What you can make | What you need |
| --- | --- | --- |
| In the browser | Photo edits, storyboards, animated titles and video cuts | A recent browser. [Pixel art and speech](docs/getting-started.md#try-a-browser-model) download small models on first use. |
| With a local model | Images with Z-Image Turbo and clips with Wan | [Connect ComfyUI](docs/local-model.md) and install the matching model files. |
| With your own key | Images from a text prompt through ImagineArt, fal or Replicate | A [provider account and launcher](docs/provider.md). The service receives the prompt and can charge for the request. |

### Run on your computer

[Download the launcher](https://github.com/imagine-art/OpenHiggsfield/releases/latest), unzip it and open **Start OpenHiggsfield**. For a source checkout, use Node.js 24 and npm.

```sh
git clone https://github.com/imagine-art/OpenHiggsfield.git
cd OpenHiggsfield/browser-studio
npm start
```

The first run installs dependencies, builds the site and opens the local studio. To connect ImagineArt from source, use `npm start -- --imagineart` and enter your key at the private prompt. To serve the browser tools in a container, see [Docker Compose](docs/self-hosting.md#start-with-docker-compose).

## Models and rates

ImagineArt makes OpenHiggsfield. [Compare all models and estimate a batch](https://imagine-art.github.io/OpenHiggsfield/#/rates) in **Models and rates**, or use the [saved catalog](browser-studio/apps/web/src/data/rates.json). You can check prices without a key. Review the provider’s rate for your settings before submitting a job.

<!-- rates:start -->
Ten lowest ImagineArt rates for one 1K image on 2026-12-29, in US dollars. A dash means no matching public quote was found.

| Model | ImagineArt · Official | Other providers at 1K |
| --- | ---: | --- |
| GPT Image 2.5 Flare | $0.012 | — |
| GPT Image 2.5 Sunburst | $0.012 | — |
| Seedream 5.0 Flash | $0.018 | — |
| Seedream 5.5 | $0.018 | fal $0.03 |
| Grok Imagine 2.0 | $0.021 | — |
| Nano Banana 2.1 | $0.024 | fal $0.0396 |
| GPT Image 2.6 Flare | $0.042 | — |
| GPT Image 2.6 Sunburst | $0.042 | — |
| Nano Banana 3 | $0.045 | — |
| GPT Image 2 | $0.048 | — |
<!-- rates:end -->

## How it works

```mermaid
flowchart LR
  A[Browser studio] <--> B[(Local library)]
  A --> C[Browser editors]
  A <--> D[Local runner]
  D <--> E[ComfyUI]
  D <--> F[Provider API]
  C --> G[Export]
  B --> G
```

## Built on

Thanks to [FreeCut](browser-studio/vendor/freecut/UPSTREAM.md) for the multitrack timeline, [miniPaint](browser-studio/apps/web/public/vendor/minipaint/UPSTREAM.md) for layer editing, [React](https://react.dev/) and [Vite](https://vite.dev/) for the web app, [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) for browser speech, [glfx.js](https://github.com/evanw/glfx.js) for video effects and [Yjs](https://yjs.dev/) for shared rooms. See the [architecture](ARCHITECTURE.md) and [third-party notices](THIRD_PARTY_NOTICES.md).

## Roadmap and contributing

See [what changed](CHANGELOG.md) and [what’s being discussed](ROADMAP.md). The [contributing guide](CONTRIBUTING.md) covers setup, checks and adding a model or tool.

## Community

[Join Discord](https://discord.gg/ETFn9MzWvG) · [Get help](SUPPORT.md) · [Report a bug or request a model](https://github.com/imagine-art/OpenHiggsfield/issues/new/choose) · [Code of conduct](CODE_OF_CONDUCT.md) · [Report a vulnerability privately](SECURITY.md)

## Licence

OpenHiggsfield is released under the [Apache License 2.0](LICENSE). Third-party code and model weights have their own terms.
