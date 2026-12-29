# Storyboard

Start at `/storyboard-generator` for the illustrated guide, or open `/storyboard` directly. Type an idea, set the frame count and choose **Plan frames locally** to get editable camera suggestions. These are prepared in the browser. Generating pictures uses the selected model.

In **Scene by scene**, move the camera suggestions into the order you want or replace them with your own descriptions. Add references from your computer or Library. The current tab keeps the draft and its uploaded picture references for your session until you submit it. One-sheet mode makes a single image and does not support references or individual retakes.

## Choose pictures

- **Retake** makes one new version. **Retry** on a failed or stopped frame follows the same path. Each new version keeps that frame's original settings and uses the chosen take of the preceding story frame as context. Finish that earlier picture first.
- The take menu lets you revisit an older result. Retaking a picture leaves later pictures alone.
- The arrows under each result change playback order. Uncheck a picture to leave it out. The current tab remembers order, selection and take choices. These browser choices are separate from the original generation order.
- **Editor** creates a new saved edit from the selected pictures, each initially three seconds long. **Animate these panels** hands the pictures to the animation tool. **Make the film** submits the selected frames for a video run. Both animation options require at least two finished frames.

## Verification

On a disposable demo server with all real providers disconnected, run `node scripts/check-storyboard-production.mjs --run PORT`. Chrome uploads an original picture, reloads the draft, recovers after an interrupted submission, receives simulated pictures, retakes one frame and opens selected pictures on the Editor timeline. It compares the saved clip URLs to the chosen versions. It does not test the output quality of a real model.

Use `node scripts/check-storyboard-guide.mjs --run PORT` to check the public page and navigation. With no arguments, the two scripts check their last local evidence offline.

The signed-out comparison at the public storyboard page (`/storyboard-generator`) measured a 52 px header, a centered two-line title and a primary action at 390 and 1440 px. The guide uses original lighthouse illustrations, example workflows and a direct path into the composer. The public page's subscription and testimonial sections do not apply to a self-hosted installation.

The generation and timeline code comes from the existing [Fuobe studio](https://github.com/workingprototype/Fuobe) (MIT). We also reviewed [Backlot](https://github.com/Arfolomew/backlot), [Massless](https://github.com/ChuckGPTX/massless) and [Freefield](https://github.com/anthonyfuar/freefield) (MIT). Their job queues, camera tools and catalogs do not track this studio's frame dependencies, project ownership and run approvals. The retake controls use the same queue and approval checks as the existing board.
