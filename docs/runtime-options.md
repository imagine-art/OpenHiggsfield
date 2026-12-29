# Choose where to run a tool

| Goal | Setup | Where the work goes |
| --- | --- | --- |
| Edit a picture, make a storyboard or cut a movie | [Open the studio](getting-started.md) | The browser saves projects locally. Download a copy before switching sites or devices. |
| Draw a pixel sprite or read text aloud | [Browser models](getting-started.md#try-a-browser-model) | Your browser downloads the model files and runs them on your device. |
| Generate an image or a short silent video on your GPU | [ComfyUI and the launcher](local-model.md) | ComfyUI processes the request on your computer. Allow space for [the model files](local-model.md#check-space-and-memory). |
| Find highlights, narrate a short, dub a video, clone a voice or animate a portrait | [Local Python tools](local-model.md#install-a-python-tool) | The local helper downloads the selected tool. Some options send text to a paid service. |
| Run an image workflow on a rented GPU | [Colab](local-model.md#use-a-colab-session) | The notebook runs on a cloud machine. Check session limits, model terms and fees. Download your files before stopping the session. |
| Use a hosted model | [Provider keys](provider.md) | The selected service receives your prompt and any inputs you submit. Check charges before confirming. |

To serve the interface yourself, follow [self-hosting](self-hosting.md). A static host supplies the page. The local helper and desktop runner are [separate programs](api.md).
