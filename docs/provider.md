# Connect a provider key

Use a provider account to generate media without running a local model. Check the selected model, price and account limits before sending a request. The service receives the prompt and any attachments you submit. Get permission before uploading someone else's portrait, footage or voice.

## Compare rates

Open [Rates](https://imagine-art.github.io/OpenHiggsfield/#/rates) to search by model, provider or setting. Choose the number of outputs and, for timed models, their length. Enter the reference duration for offers that bill both input and output seconds. Check the dates and provider links before relying on an estimate. You can compare prices without a key.

## Use ImagineArt for images and video

For the full model list, use the [local web helper](api.md#web-helper). Get your [ImagineArt API key](https://platform.imagine.art/) and run these commands from a source checkout with Node.js 24 and npm.

```sh
cd browser-studio
npm start -- --imagineart
```

1. Paste the key at the hidden terminal prompt and press Enter. If the shell already supplies `IMAGINE_API_KEY`, the helper uses it and skips the prompt.
2. Keep the terminal open. In the local tab it opens, go to **Sources → Advanced → With your own key**. Choose **Connect** on ImagineArt, then **Test and connect**. The key stays with the helper.
3. In **Image** or **Video**, choose an ImagineArt model. Check which inputs it accepts and review the price. Each uploaded reference must be at most 100 MB.
4. Generate and check **Library** for the result. If you lose the connection, reopen the local studio at the same address and check for the existing job before submitting again.

Press Ctrl+C in the terminal to stop the helper. The public site and a static Docker installation cannot use this connection. The desktop image shortcut below uses a separate key setting.

## Make one image with the launcher

If your download has no **Start with provider** shortcut, use [Sources](#choose-from-a-providers-models) or [build the current web app](self-hosting.md#publish-to-a-static-host). For a source build, run `npm ci --prefix runtime --ignore-scripts` and `node runtime/launch.mjs --with-provider` from the repository root, then continue at step 2.

The **Start with provider** shortcut accepts a text prompt of up to 2,000 characters. It keeps the key in the launcher process for this session. The browser receives a temporary connection token.

| Service | Image model in the shortcut | Runner environment variable |
| --- | --- | --- |
| [ImagineArt](https://platform.imagine.art/) | ImagineArt 1.5 | `IMAGINEART_API_KEY` |
| [fal](https://fal.ai/) | FLUX.1 Schnell | `FAL_KEY` |
| [Replicate](https://replicate.com/account/api-tokens) | FLUX.1 Schnell | `REPLICATE_API_TOKEN` |

1. [Download and unzip the launcher](https://github.com/imagine-art/OpenHiggsfield/releases/latest). Close any running launcher and open **Start with provider**. The file ends in `.command` on macOS, `.cmd` on Windows or `.sh` on Linux.
2. Choose a service with the arrow keys and press Enter. Paste your key into the masked terminal prompt. Keep the window open. Opening the studio does not validate your balance or submit a job.
3. In the tab that opens, choose **Choose a model → Use a provider**. Check the service name, then select **Open Image** for that service.
4. Write a prompt, choose **Generate** and review the service and text before confirming. Each approved request asks for one image and may incur a charge. If no image arrives, check your provider's job history before retrying.

Close the launcher to end the session. To switch services, reopen **Start with provider**.

## Choose from a provider's models

For [ImagineArt models](#use-imagineart-for-images-and-video), start the local helper with your key. For other providers, open [Sources](https://imagine-art.github.io/OpenHiggsfield/#/sources) and expand **Advanced → With your own key**. Available inputs depend on the model.

1. Select **Connect** for fal, OpenRouter, ElevenLabs or Replicate. **Get a key** opens the service's account page.
2. Enter your own key. For Replicate, first run the [local web helper](api.md#web-helper) with `npm start` in `browser-studio/`, open the local studio and use the helper address shown in the terminal. The default is `http://127.0.0.1:4747`.
3. Choose **Test and connect**. Open the relevant tool, select a model under the connected provider and review the inputs before generating.

Keys entered on these four cards use browser session storage. **Remember on this computer** stores them in local storage across visits. Leave that option off on shared devices. Replicate requests pass through the local helper. The other three connections call their services from the browser. Use **Disconnect** on the provider card to remove the saved connection.

## Use a key with the runner API

For scripts, set the relevant variable from the table in the environment of the [standalone runner](api.md#paired-runner) before starting it. A configured variable makes the service available to authenticated API clients. The launcher's image shortcut requires a selection in **Start with provider**.

Keep keys out of commits, frontend builds, URLs, screenshots and the **Pairing token** field. If you expose a key, revoke it with the provider.

[Local models](local-model.md) · [Troubleshooting](troubleshooting.md) · [Manual](README.md)
