# Starting a project

The picture, video, editing and story collections have their own starting pages. A brief opens in the appropriate studio for review. It never starts a generation by itself. Starting an upload saves a file in the current studio. Check the model and settings before you generate.

- Image pages start with Z-Image Turbo. Attaching a picture changes the choice to Qwen Edit, which can work from an original. Discard the attachment to go back to the selected generator.
- Video pages start with Wan 2.1 Compact. You can choose duration, frame shape and a first picture. The compact model fits the photo to the frame and encodes it as the start of the clip. Cropping and compression may change the picture.
- For a clip, choose a short MP4, MOV or WebM. The tool opens the video editor or the removal workspace with the uploaded clip. Describe a single object or text area to remove.
- The slide maker accepts one title and several lines per slide. Leave a blank line between slides. Choose a palette, present, and move between slides with the controls or arrows. Save your outline as Markdown, or use Print and choose Save as PDF. The browser keeps a local draft.

## Review

The public starting screens differ in title wrapping, description height, form height and whether the main action is a link or a composer. Each route has its own desktop and phone dimensions. On smaller screens the controls can wrap below the text. The actual tools keep the studio’s local models, original examples, original artwork and separate review before generation.

Run `node scripts/check-tool-pages.mjs story --run PORT` against a disposable local production server. Repeat with `image`, `video` and `edit`. The review uses the local layout measurements, a previously exported studio picture and a studio clip. It blocks external requests and generation, checks target links and draft fields, and compares the first action against the public layout at 390 × 844 and 1440 × 900. Each pair shows the measured heading, description and primary control beside the local screenshot. An incorrect destination, a changed source, an action displaced by more than two pixels or an incomplete export fails the check. Omit `--run PORT` to verify existing evidence.
