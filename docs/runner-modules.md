# Changing a desktop runner adapter

This guide covers the paired desktop runner in `runtime/`. For the optional Python tools installed by the web helper, see [first setup](local-model.md#install-a-python-tool) and the [source catalog](../browser-studio/apps/runner/src/module-catalog.ts).

The [registry](../runtime/modules.mjs) selects nine adapters at startup. Each adapter exports a plain object with a stable `id`, an interface name and major version in `contract`, a numeric `version` such as `1.0.0` for the implementation, and the methods below. A new implementation can keep the same contract. An incompatible contract, wrong ID, malformed version or missing method stops startup before the runner listens.

| Adapter | Contract | Methods and results |
| --- | --- | --- |
| [comfyui](../runtime/adapters/comfyui.mjs) | `local-image/1` | `inventory()` returns availability, device info and checkpoint names. `generate(input, pause)` returns a local ComfyUI image URL. |
| [fal](../runtime/adapters/fal.mjs) | `hosted-image/1` | `generate(prompt, api, pause)` returns a hosted image URL from fal. |
| [replicate](../runtime/adapters/replicate.mjs) | `hosted-image/1` | The same method submits and polls a Replicate prediction. |
| [imagineart](../runtime/adapters/imagineart.mjs) | `hosted-image/1` | The same method submits and polls an ImagineArt generation. |
| [hardware](../runtime/adapters/hardware.mjs) | `hardware/1` | `detect(devices, directory)` reports the GPU, dedicated or shared memory, system memory and available disk space. |
| [huggingface](../runtime/adapters/huggingface.mjs) | `checkpoint/1` | `download(model)` streams the pinned checkpoint from [Hugging Face Hub](https://github.com/huggingface/huggingface.js). |
| [media](../runtime/adapters/media.mjs) | `fal-media/1` | `run(input, env)` submits a confirmed media job, checks a request ID or requests cancellation with the fal JS SDK. |
| [agent](../runtime/adapters/agent.mjs) | `local-chat/1` | `run(input)` lists installed Ollama models or sends a prompt to the loopback service. |
| [score](../runtime/adapters/score.mjs) | `local-score/1` | `run(input, env)` submits an original track description to a local ACE-Step instance or polls for an MP3. |

See the [paired runner API](api.md#paired-runner) for routes and examples. Run only one listener on port 8789.

The image adapters use milliseconds for `pause`. Hosted adapters get an authenticated `api(path, body?)` function that accepts paths on one provider origin. Omitting the body performs a GET. The runner fetches the resulting image without API credentials and checks its host, MIME type and size. The installer verifies bytes and SHA-256 before publishing a file. The browser keeps the same paired routes and provider IDs.

## Upgrade or roll back

1. Use a clean working tree. Replace only the selected adapter with its reviewed version, or change its static import in `runtime/modules.mjs` to a second local implementation. Keep the existing ID and contract. The ComfyUI deployment stays separate from its HTTP adapter.
2. For an SDK change, pin just that package. For example, `npm install --prefix runtime --save-exact --ignore-scripts @huggingface/hub@2.19.0` selects the original download SDK. Review the changes to both package files.
3. Run the checks below from the repository root in a separate checkout. For a rollback, restore the individual adapter from a known good revision and pin the previous SDK version if it changed. Run the checks again.
4. Start the verified runner when outstanding jobs are done and pair with the new token. A running process retains its selected modules.

```sh
npm ci --prefix runtime --ignore-scripts
npm test --prefix runtime
```

The tests use local fixtures, mock requests and a temporary loopback port. They exercise the Hub SDK interface without spending credits or downloading a model.

## Override one module in an embedding application

Pass a reviewed adapter directly when constructing a server. This example assumes a custom entry point in `runtime/` that already holds a private pairing token.

```js
import { runner } from './server.mjs'
import replicate from './adapters/replicate.mjs'

const server = runner(token, { modules: { replicate } })
server.listen(8789, '127.0.0.1')
```

Only trusted local code should supply modules. They run with the runner's process permissions. HTTP input cannot select files, install code or set module versions. See [the runner guide](../runtime/README.md) for pairing, keys and local model setup.
