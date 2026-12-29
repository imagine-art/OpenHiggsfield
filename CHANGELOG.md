# OpenHiggsfield changelog

This is a selection of changes from [the commit history](https://github.com/imagine-art/OpenHiggsfield/commits/main/). For packaged downloads, use [GitHub Releases](https://github.com/imagine-art/OpenHiggsfield/releases).

## Unreleased

### Coming in the next version

- The multitrack editor saves a project archive with its media. Existing linked timelines still open in the original editor.
- Rates compares provider quotes by billing unit and estimates the cost of a batch.
- The repository now includes a [tool manual](docs/README.md), [editable example projects](examples/README.md) and a [Docker Compose setup](docs/self-hosting.md).

[Changes on main since studio-2026.12.29](https://github.com/imagine-art/OpenHiggsfield/compare/studio-2026.12.29...main)

### Create and edit

- Generate pixel art and English speech in the browser. Record or mix dialogue, cue a voiceover, and lower the original soundtrack while speech plays.
- Edit selected areas of a picture, remove a background locally, and exchange layered projects as OpenRaster files.
- Keep alternate takes when moving shots between Storyboard and Cinema. Export timed voice tracks with an animatic.
- Move editable Cinema and Editing Room projects between devices with their source media. Compare versions and recover deleted media in Library.

### Models and desktop launcher

- Added verified Z-Image Turbo downloads and a choice of standard or compact Wan video packs on compatible ComfyUI setups.
- Added **Start with provider** for a session with fal, Replicate, or ImagineArt. Review a text-to-image request before sending it. The key stays in the launcher.

### Fixes

- Aligned timeline playback, subtitles, and exported frames. Preserved stacked effects through undo and export.
- Fixed keyboard, touch, and Back navigation in menus and search.

## [studio-2026.12.29](https://github.com/imagine-art/OpenHiggsfield/releases/tag/studio-2026.12.29) · 29 December 2026

- Shipped the browser studio and portable launchers for macOS, Windows, and Linux, with a local runner and model setup guide.
- Added storyboard soundtracks and timed effects in Editing Room, with editable timeline and MP4 export.
- Added shared Canvas rooms, mobile navigation, and a local profile for recent projects.
- Added a searchable guide with desktop and phone views.

[Source at this release](https://github.com/imagine-art/OpenHiggsfield/tree/0dfcd6d09e641eb0295c5d98d5239d2ad29a6b0e)
