# Studio tools

Use the [tool guides](../../docs/tools/README.md) for walkthroughs. This page connects the controls to the code that handles media, project files and shared rooms. Run the commands below from [the browser workspace](../README.md#run-locally-from-source).

## Edit a moment

Open [Moments](../../docs/tools/moments.md) and choose **Use sample**. Effect ranges use absolute timeline seconds. Trimming or reordering a clip leaves its effect range in place.

Preview and export share the [renderer](../apps/web/src/kit/edit-renderer/film.ts). It applies [WebGL effects](../apps/web/src/kit/edit-renderer/effects.ts) after transitions and before titles and captions. **Original** bypasses the effects in preview only. Export renders the edited version. If an effect appears at the wrong time, check its range in the [timeline model](../packages/studio-core/src/moments.ts) before changing the renderer.

## Animatic audio

In an [animatic](../../docs/tools/animatic.md), the soundtrack delay starts at the beginning of the film. A recording attached to a shot starts relative to that shot. A four-second shot with a one-second delay has room for three seconds of speech.

When a shot changes length, [syncAnimatic](../packages/studio-core/src/edit.ts) recalculates the cue from the original recording. Extending the shot can restore audio cut short in the preview. Moving or trimming the sound directly detaches it from the shot.

## Move an edit between browsers

Use **Share editable timeline** in Editing Room, then **Save editable timeline**. In the other browser, choose **Community → Projects → Open project file**. See [project import and export](../../docs/tools/projects.md).

**An `.ohfedit` file includes full originals, even trimmed video and muted audio.** Use **Export** to share only the rendered movie.

The [timeline file](../packages/studio-core/src/edit-bundle.ts) begins with `OHFEDIT1` and a four-byte big-endian length for the UTF-8 JSON metadata. The metadata can occupy up to 16 MiB. One copy of each source file follows it. Cinema Studio uses [a separate storyboard format](../packages/studio-core/src/bundle.ts) with the extension `.openhiggsfield.json`.

## Edit a selection

[Edit image](../../docs/tools/edit-image.md) handles **Adjust** and **Remove** in the browser. For Z-Image Turbo, the editor fits the image and mask inside a 512 × 512 square before sending them to the paired runner. The browser removes the padding and applies the result inside the selection at the original dimensions. Thin marks can disappear at the smaller size. See the [selection code](../apps/web/src/features/image-editing/region.ts).

## Native image size

For [Z-Image Turbo on a paired computer](../../docs/local-model.md), the [device adapter](../packages/providers/src/adapters/device.ts) converts the selected shape and **Size** to these pixel dimensions. Full uses more memory.

| Shape | Draft | Full |
| --- | --- | --- |
| Square | 512 × 512 | 768 × 768 |
| Landscape | 512 × 384 | 1024 × 768 |
| Portrait | 384 × 512 | 768 × 1024 |
| Widescreen | 512 × 288 | 1024 × 576 |
| Vertical | 288 × 512 | 576 × 1024 |

## Run a Canvas

Try [Local voiceover](../../docs/tools/canvas.md) to trace a text input through Kokoro and the audio level controls. The [workflow engine](../packages/studio-core/src/flow.ts) checks port types, rejects cycles and groups independent steps that can run together.

**Retry** reuses unchanged results if their files are still available. **Stop** prevents later submissions. A provider can still finish and charge for a job it already received. Check the provider's history before retrying.

## Relay and verification

Start with **Local tabs** in [Live Canvas](../../docs/tools/live-canvas.md). Both tabs need the same browser profile and studio address. For separate profiles, run `npm run rooms` in another terminal, serve the studio over HTTP on localhost and select **Local relay** in both sessions.

The [relay](../scripts/rooms.mjs) listens on `127.0.0.1:1234` by default. It forwards Yjs updates while peers are connected. Anyone with the room code and access to the relay can edit. Each participant keeps their own media and results. Choose **Save & exit** before closing the last tab to keep a local copy.

Run `npm run test:rooms` to check synchronization and room separation. For [video conversion](../../docs/tools/video-edit.md), verify the downloaded file in a compatible player. Frame interpolation can distort moving edges, and the HDR option requires a browser that can encode 10-bit VP9.
