# Starting a project

Open [Image](http://localhost:3000/ai-image), [Video](http://localhost:3000/ai-video) or [Edit](http://localhost:3000/image-editing). The first two accept a prompt and an optional starting picture. Adding a picture to Image selects a model that can edit it. Removing it restores the selected image model. Video keeps durations supported by the selected model. On a phone, choose **Plan a shot** to reveal the Video form. Edit starts with the picture.

Continuing sends the selected picture to the studio and opens a draft. The full workspace lets you review the brief, model and output settings before starting a job. You can also go straight to `/image`, `/video` and `/edit`.

## Layout review

Side-by-side browser review at 1440 × 900 and 390 × 844 used box diagrams of public pages and our screens. No public images, branding, example text, or fonts were imported. The old direct links landed inside the full workspace, with a double header up to 101 px high, a 760 px composer and no opening scene. The new header is 52 px tall. Its desktop navigation starts at (44, 6) and spans 917 × 40. The mobile menu scrolls separately. All three pages use original illustrations, a reduced-motion option, direct links into the tools and local setup in place of account onboarding.

| Route | Desktop measurements | Phone measurements |
| --- | --- | --- |
| /ai-image | Heading at (272, 270), 896 × 216. Form at (381, 632), 678 × 116 | Heading at (24, 136), 342 × 108. Form at (24, 332), 342 × 168. Action 318 × 40 |
| /ai-video | Heading at (321, 310), 799 × 144. Same form position plus duration control | Heading at (24, 188), 342 × 108. Action reveals settings, first section ends at 584 |
| /image-editing | Left heading at (96, 258), 672 × 120. Intro 512 × 78 | Picture 390 × 380, heading at (16, 432), 358 × 108. Intro 358 × 48 |

The first Video phone title wrapped to two lines, shifting the top by 18 px. Its new line breaks restore the three-line height. The phone Edit heading grew from 260 to 358 px. The desktop nav gained Motion, Characters, Storyboard, Marketing and Agent. Matching positions and sizes cover the header, headings, introductory paragraphs, visible prompt area and settings. The links below lead to studio tools and setup help. Their number and the total scroll lengths differ from the public marketing pages.

## Repeat the checks

With a disposable local studio in open mode, demo off, and a local Chrome set in `CHROMIUM_PATH`, run `node scripts/check-studio-launch.mjs --run PORT`. It checks menu access, heading and form geometry, invalid file recovery, model transitions, picture removal, the prompt, duration and aspect passed to the composer, and saved file bytes. It permits local reads and Edit uploads only. Six sets of screenshots and their checksums are under `coverage/studio-launch`. Running without arguments verifies that record. `vitest run tests/launch-draft.test.ts` covers draft parsing and model constraints.

The pages use the MIT-licensed [Fuobe](https://github.com/workingprototype/Fuobe) composer and upload service. The checks use [Playwright](https://github.com/microsoft/playwright) under Apache-2.0.
