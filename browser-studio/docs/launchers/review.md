# Image and Video launchers

Compared the signed-out [Image](https://higgsfield.ai/ai-image) and [Video](https://higgsfield.ai/ai-video) pages with the browser studio in Chrome on 29 December 2026. We opened each pair side by side at 1440 × 900 and 390 × 844. Only the layout, controls and navigation were compared. Remote imagery, fonts and signed-in requests were blocked. The checked-in screenshots show our own pages and procedural scenes.

To repeat the local checks from the browser studio, run

```sh
npm run build
STUDIO_SCREEN_DIR=docs/launchers node scripts/check-launchers.mjs
```

The script uses fresh visits to both route spellings, a production build under a project subpath and a real 1120 × 630 JPEG from the studio. It fails on layout overflow, browser exceptions, unexpected network calls or lost inputs. It never submits a generation.

## First screen

| Item | Desktop | Phone |
| --- | --- | --- |
| Main section | Starts at 52 px, height 788 px | Starts at 52 px, height 532 px |
| Image heading | 896 × 216 at (272, 270) | 342 × 108 at (24, 136) |
| Video heading | 799 × 144 at (321, 310) | 342 × 108 at (24, 188) |
| Add image | 32 × 32 at (397, 648) | 32 × 32 at (36, 344) |
| Prompt | 474 × 48 at (441, 648) | 274 × 48 at (80, 344) |
| Generate | 120 × 80 at (923, 652) | 318 × 40 at (36, 448) |
| Video on a phone | Same form as Image with duration | Editor entry 170 × 48 at (110, 400) |

The original desktop section was 22 px too tall, the phone Video title wrapped to two lines and the mobile Image submit button was 8 px too tall. The controls above now match the measured public positions. The first three-step section begins at the same point and ends within 1 px at both sizes. Model names, available settings and the extra shortcut to the full editor reflect the locally supported inputs. The phone retains an accessible menu for the independent tools.

| Route | Screens | Editor handoff | Measurements |
| --- | --- | --- | --- |
| `#/image` and `#/ai-image` | [Desktop](image-1440.jpg), [phone](image-390.jpg) | [Desktop](image-handoff-1440.jpg), [phone](image-handoff-390.jpg) | [Desktop](image-1440.json), [phone](image-390.json) |
| `#/video` and `#/ai-video` | [Desktop](video-1440.jpg), [phone](video-390.jpg) | [Desktop](video-handoff-1440.jpg), [phone](video-handoff-390.jpg) | [Desktop](video-1440.json), [phone](video-390.json) |

## Interaction checks

- Image accepts a real file, explains why the sprite model cannot take a reference, blocks the incompatible submission and offers a model switch. The editor retains the picture and typed prompt.
- Video on desktop accepts a first frame and a length change before the full editor opens. The phone button opens the same form. Both keep the file, chosen length and prompt through the handoff. [Desktop](video-conflict-1440.jpg) and [phone](video-conflict-390.jpg) show the incompatible start frame. The suggested model accepts the picture and restores the action.
- The model search handles empty results. Choosing a model or opening an example returns to the prompt without submitting. Guide carousels can advance and return. Lesson links open a specific lesson and the accordion opens one answer at a time.
- There are three steps, seven image tools or three video comparisons, eleven learning destinations, ten answers, 54 image or 58 video links, and nine groups of footer links. The signed-out public subscription area was empty during the comparison. The browser studio shows actual local, browser and provider requirements. This section is shorter.

## Below the fold

The previous short guide lacked the illustrated tools, selectable examples, full lesson rail and model directory. The Image page now offers five starting ideas per project card. Video links to 14 models around the model picker on desktop and scrolls the choices horizontally on a phone. The expanded picker retains search. All previews in the guides come from the scene library.

The table shows public and local heights in CSS pixels after fonts settle. The test allows 32 px for line wrapping in lower sections and 4 px in the first guide. It checks the first screen positions exactly. The subscription area is excluded from the comparison because this project has no paid plan.

### Image

| Area | Desktop public / local | Phone public / local |
| --- | --- | --- |
| start | 966 / [965](image-guide-1440.jpg) | 1970 / [1971](image-guide-390.jpg) |
| image tools | 1873 / [1876](image-image-tools-1440.jpg) | 2746 / [2764](image-image-tools-390.jpg) |
| selector | 998 / [1005](image-selector-1440.jpg) | 1183 / [1186](image-selector-390.jpg) |
| cases | 1054 / [1052](image-cases-1440.jpg) | 812 / [810](image-cases-390.jpg) |
| animate | 510 / [511](image-animate-1440.jpg) | 490 / [492](image-animate-390.jpg) |
| options | n/a / [585](image-options-1440.jpg) | n/a / [1034](image-options-390.jpg) |
| lessons | 626 / [626](image-lessons-1440.jpg) | 774 / [776](image-lessons-390.jpg) |
| faq | 836 / [835](image-faq-1440.jpg) | 988 / [956](image-faq-390.jpg) |
| more | 520 / [500](image-more-1440.jpg) | 1576 / [1568](image-more-390.jpg) |
| Footer | [Five columns](image-footer-1440.jpg) | [Two columns](image-footer-390.jpg) |

### Video

| Area | Desktop public / local | Phone public / local |
| --- | --- | --- |
| start | 1022 / [1021](video-guide-1440.jpg) | 1876 / [1875](video-guide-390.jpg) |
| movie tools | 2219 / [2218](video-movie-tools-1440.jpg) | 1758 / [1757](video-movie-tools-390.jpg) |
| scenes | 720 / [720](video-scenes-1440.jpg) | 632 / [631](video-scenes-390.jpg) |
| cinema | 936 / [936](video-cinema-1440.jpg) | 532 / [532](video-cinema-390.jpg) |
| shots | 817 / [816](video-shots-1440.jpg) | 547 / [549](video-shots-390.jpg) |
| catalogue | 980 / [980](video-catalogue-1440.jpg) | 552 / [552](video-catalogue-390.jpg) |
| cases | 854 / [854](video-cases-1440.jpg) | 704 / [706](video-cases-390.jpg) |
| options | n/a / [585](video-options-1440.jpg) | n/a / [1054](video-options-390.jpg) |
| lessons | 626 / [626](video-lessons-1440.jpg) | 774 / [776](video-lessons-390.jpg) |
| faq | 900 / [907](video-faq-1440.jpg) | 1124 / [1092](video-faq-390.jpg) |
| more | 520 / [542](video-more-1440.jpg) | 1656 / [1664](video-more-390.jpg) |
| Footer | [Five columns](video-footer-1440.jpg) | [Two columns](video-footer-390.jpg) |

The heading “Common questions” fits one line on a phone. That shortens each phone section by 32 px. The [heading check](../original-headings/review.md) verifies the rendered heights and opens the instructions for editing a detail.

