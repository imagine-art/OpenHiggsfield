# OpenHiggsfield changelog

This is a selection of changes from [the commit history](https://github.com/imagine-art/OpenHiggsfield/commits/main/). For packaged downloads, use [GitHub Releases](https://github.com/imagine-art/OpenHiggsfield/releases).

## Unreleased

[Changes since 1.0.0](https://github.com/imagine-art/OpenHiggsfield/compare/v1.0.0...main)

### Choose an export format

Linked timelines in the Editing Room export as H.264, VP9 or AV1, and the list shows what your browser can write. In browsers without H.264, movies across the studio are now encoded frame by frame as VP9 instead of being recorded while they play. See [Editing Room](docs/tools/editing-room.md#choose-an-export-format).

### Back up the whole studio

**Library → Back up** downloads everything the studio keeps in this browser as one file and restores it in another browser, computer or address, without provider keys. The same page can ask the browser to keep the studio's storage.

### Finish an edit in another editor

A linked timeline in Editing Room now exports with its original files as OpenTimelineIO and Final Cut Pro 7 XML, with captions as SRT, so the work can continue in DaVinci Resolve, Premiere Pro or Kdenlive.

### Check a local setup

**Check setup** in the downloaded studio, or `node runtime/launch.mjs --doctor`, explains why local generation is not working: the connection to ComfyUI, the graphics device, missing or interrupted model files and disk space. The report hides home folders and keys, so it can go into an issue.

### Fixed

- An interrupted SDXL or SD 1.5 download now continues where it stopped, as the model packs already did, instead of starting 4 to 7 GB again.
- Splitting a shot that had been trimmed shorter than a voice line's start delay left an empty sound behind, and the edit could no longer be saved as a shareable timeline. The line now waits on the second part, and affected edits can be shared again.

### Fade sounds and lower music under voices

Sounds on a linked timeline in Editing Room can fade in and out, and **Lower under voices** turns music down while someone speaks and back up afterwards. The preview, the export and shared timelines keep the same levels. See [Editing Room](docs/tools/editing-room.md#fade-a-sound-and-lower-music-under-voices).

### Cut footage to the music

On a linked timeline in the Editing Room, **Cut on the beat** finds the tempo of the music, shows the beats on the timeline and trims each shot so that the picture changes with them. Titles, captions and effects move with their shots. See [Editing Room](docs/tools/editing-room.md#cut-on-the-beat).

### Steady a shaky clip

[Steady a clip](docs/tools/steady.md) smooths handheld movement in the browser, without an upload or a model, and compares the result with the original. Enlarged clips also no longer repeat an earlier frame when the browser reports a seek too soon.

### Cut the pauses out of a recording

**Find pauses** in a linked timeline marks the silent parts of a voiceover or a talking clip. Choose which to remove and the picture, voice, captions, titles and effects close up together, while music plays on. It runs in the browser, and one Undo brings everything back.

### Export at the right loudness

Check the loudness and peaks of a linked timeline in Editing Room before you export it. **Export loudness** can prevent distortion or match a level for online video, speech or broadcast. **Mix with video** has the same choice. Existing edits export as before.

### Cut a storyboard on the beat

Storyboard Generator finds the tempo of an animatic soundtrack in the browser and moves every cut to the nearest beat, or every two, four or eight beats. A beat line compares the old and new cuts before anything changes, and Undo restores the previous timing. Production files keep shot lengths to the hundredth of a second. See [Animatic](docs/tools/animatic.md).

### Google Gemini as a source

Connect a Google AI Studio key in Sources to make Nano Banana pictures, Gemini Omni video and Gemini speech directly with Google. See [the setup guide](docs/provider.md#google-gemini).

### Batches wait for busy providers

When a provider answers that it gets too many requests, the studio waits and sends the refused job again instead of losing it. Refused jobs wait in one line per account, show how long they wait and can be stopped. This covers paid pictures, video and sound from ImagineArt, fal, Replicate, OpenRouter and ElevenLabs.

### Arrange motion layers on the preview

In Motion Design, drag a title, chart, logo or text layer on the preview to move, resize or turn it, or use the keyboard. Layers snap to the middle and the margins. The screen is also translated into Spanish and Arabic, and its preview no longer misplaces text in Arabic. See [Motion Design](docs/tools/motion-design.md#arrange-layers-on-the-preview).

### New pictures and clips

Film stills replace the drawn 3D scenes on every cover, and six new clips loop on the home page and in Community. We made them with ImagineArt and Happy Wan from our own prompts, which are in [the record](browser-studio/docs/preview-media.json). The pictures are AVIF files, checked to look the same as the originals, and the README header is a smooth animation at a fraction of its earlier size.

### Fixes

- The list of elements that opens on `@` in a prompt can be used from the keyboard: the arrow keys choose, and Enter or Tab inserts. Enter no longer inserts an element while an input method is still composing a word.

## [1.0.0](https://github.com/imagine-art/OpenHiggsfield/releases/tag/v1.0.0) · 29 December 2026

The first stable release of the browser studio. OpenHiggsfield is free and open source under Apache 2.0.

### Create and edit

- **Rates** compares provider prices by billing unit, with ImagineArt first, and estimates the cost of a batch.
- The multitrack editor saves a project archive with its media. Existing linked timelines still open in the original editor.
- Generate pixel art and English speech in the browser. Record or mix dialogue, cue a voiceover, and lower the original soundtrack while speech plays.
- Edit selected areas of a picture, remove a background locally, and exchange layered projects as OpenRaster files.
- Keep alternate takes when moving shots between Storyboard and Cinema. Export timed voice tracks with an animatic.
- Move editable Cinema and Editing Room projects between devices with their source media. Compare versions and recover deleted media in Library.

### New: Storyboard app

[`apps/storyboard`](apps/storyboard/README.md) turns a written scene into a shot list, directs each camera, keeps characters consistent, compares takes and exports the storyboard as a video. ([#1](https://github.com/imagine-art/OpenHiggsfield/pull/1) to [#10](https://github.com/imagine-art/OpenHiggsfield/pull/10), [#12](https://github.com/imagine-art/OpenHiggsfield/pull/12), [#14](https://github.com/imagine-art/OpenHiggsfield/pull/14))

### New: the full studio, as a developer preview

[`studio/`](studio/README.md) holds the full self-hosted studio with its server, library and workflows. It needs more setup than the browser studio and is not part of the stable downloads.

### Models and desktop launcher

- Added verified Z-Image Turbo downloads and a choice of standard or compact Wan video packs on compatible ComfyUI setups.
- Added **Start with provider** for a session with fal, Replicate, or ImagineArt. Review a text-to-image request before sending it. The key stays in the launcher.

### Fixes

- A paid result that does not fit in the browser can be collected again without paying twice. ([#17](https://github.com/imagine-art/OpenHiggsfield/pull/17))
- Open tabs no longer overwrite each other's comic, series and motion drafts. ([#19](https://github.com/imagine-art/OpenHiggsfield/pull/19))
- Deleting a canvas frees its files. ([#21](https://github.com/imagine-art/OpenHiggsfield/pull/21))
- Aligned timeline playback, subtitles, and exported frames. Preserved stacked effects through undo and export.
- Fixed keyboard, touch, and Back navigation in menus and search.
- The repository now includes a [tool manual](docs/README.md), [editable example projects](examples/README.md) and a [Docker Compose setup](docs/self-hosting.md).

[Everything since the last release](https://github.com/imagine-art/OpenHiggsfield/compare/studio-2026.12.29...v1.0.0)

## [studio-2026.12.29](https://github.com/imagine-art/OpenHiggsfield/releases/tag/studio-2026.12.29) · 29 December 2026

- Shipped the browser studio and portable launchers for macOS, Windows, and Linux, with a local runner and model setup guide.
- Added storyboard soundtracks and timed effects in Editing Room, with editable timeline and MP4 export.
- Added shared Canvas rooms, mobile navigation, and a local profile for recent projects.
- Added a searchable guide with desktop and phone views.

[Source at this release](https://github.com/imagine-art/OpenHiggsfield/tree/0dfcd6d09e641eb0295c5d98d5239d2ad29a6b0e)
