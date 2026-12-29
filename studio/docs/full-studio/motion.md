# Save and reopen motion graphics

Open **Studios → Kinetic Motion**, select **Big Number** and change the number, caption, web address and note. Set your name and colours under Brand. Export options control the format, duration and frame rate. Use **Save to Library** for a silent movie. Return to the saved result to edit the same scene again.

The starting palettes use fonts shipped with the studio. Existing projects and explicit brand fonts keep their chosen faces. If a custom font is unavailable the studio asks you to change it. A missing font used to prevent export on a new installation. Original illustrated builds also start without any external brand image or product photo.

## Verification

On an isolated local owner instance with demos disabled, run `node scripts/check-kinetic-motion.mjs --run 3435` using an installed Chromium browser via `CHROMIUM_PATH`. The test creates a clip and poster at each width. Only the local upload and local save endpoints accept writes. Run `node scripts/check-kinetic-motion.mjs` to check the recorded evidence.

At 390 and 1440 pixels we changed the four text inputs, two colours, name, aspect and timing. Both saves produced a six-second square 1080 × 1080 MP4 with 144 samples at 24 fps. Chrome decoded frames at three times, with distinct images. Each Library result opened with the same recipe as the saved draft. The renderer uses WebCodecs, with no model inference or external service.

The public /kinetic route returned 404 at both widths. We used the published motion workflow and the studio’s own controls for the editor review. The phone places the preview above the Easy and Pro controls with saving fixed at the bottom. Desktop keeps the scenes, player and inspector in separate columns. The recorded desktop and phone images are in `coverage/kinetic-motion`.

We considered Lottie-web and Mediabunny. The existing Fuobe renderer already exposes editable timed scenes, brand controls, playback and a local MP4 writer. Adding a second player would duplicate the scene format and export path.

## Start from a live example

The former direct jump to the editor missed the public introduction, preview and first action. The studio now has its own /ai-motion-design page. Its player and new draft share an original six-second scene. **Edit this scene** opens it directly. An existing edited draft takes priority. **All scenes** opens the full picker.

For the side-by-side comparison we drew diagrams from element bounds at each width. No reference footage, screenshots of the original, text or fonts are shipped. The header is 52 pixels high. Both headings start at 168. The 1440 layout uses a 416 × 56 heading, 1100 × 26 copy block, 238 × 52 action and a 1248 × 616 stage starting at (96,414). At 390 the same boxes are 246 × 36, 358 × 48, 224 × 40 and 358 × 177. The stage starts at (16,404). The first phone section below uses the same 100 pixel gap, two-line heading, description and link. We kept the entire 16:9 scene visible inside the rounded stage after finding that a cover crop cut off the brand. Our controls play or stop a local render and our three examples link directly to scenes.

Run `node scripts/check-motion-intro.mjs --run 3435` to exercise both widths. It measures the opening layout, checks canvas frame changes and stopping, follows the example into the editor, changes the caption and reloads. A missing saved result must return to the picker. Opening the same scene again must recover the edited draft. Run without arguments to verify the local screenshots and evidence in `coverage/motion-intro`.
