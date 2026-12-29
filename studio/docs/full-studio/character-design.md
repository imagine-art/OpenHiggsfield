# Character design

## Character Sheet

We measured the empty public form beside the local one at 1440 × 900 and 390 × 844. The old wide layout started with two equal columns, a 101 px navigation bar and the action halfway down the screen. The revised desktop layout places a single 766 × 772 panel at (337, 100) below a 52 px header. The title starts at (366, 129), the upload area is 740 × 156 at (350, 249) and the main action is 172 × 48 at (918, 807). The heading takes less space on the right to leave room for local model and input choices. The public mobile response exposed only the 52 px header and an empty main element. We used a narrow single-column form with all three input modes above the upload area, a full-width action and the studio's phone navigation. The modes keep their descriptive accessible names. Completed sheets, pose animation, turnaround and character saving remain below the form.

The first reload check lost the description when the mode in the URL arrived before the viewer. The shared draft hook now waits for the viewer and the initial restoration before it saves. Valid existing uploads come back as local file references in the same tab. Dropping a reference removes it from the draft. No image bytes are written to session storage.

Use `node scripts/check-character-design.mjs character-sheet --run PORT` in a disposable loopback owner studio. The browser delays the viewer response, interrupts an upload, verifies the bytes on retry, reloads the uploaded reference and details, changes casting options, and reloads the description tab. The script blocks every generation. Run without `--run PORT` to verify the stored screenshot hashes.

## Character builder

The public builder redirected to its studio address, with a header and a loading indicator at both widths. The public guide (`/creator-hub/help-center/tools/how-do-i-use-ai-influencer`) informed the local design. Both entry addresses now open the same builder. Its category rail moves above the options on phones, and the review panel follows the choices. The illustrated package shows type-specific symbols and legible labels in place of unrelated decorative covers. The category, clothing and portrait options keep their accessible titles.

Run `node scripts/check-character-design.mjs influencer --run PORT` on the same setup. It checks Shuffle, reference upload and retry, clothing and direction, the second entry address, reload and removal at both widths. Run without the port flag to recheck local captures.

## Reuse

The [Fuobe](https://github.com/workingprototype/Fuobe) MIT catalog, casting options, upload handling and generation hooks already connect these tools to the studio. [Qwen Image](https://github.com/QwenLM/Qwen-Image) offers editing inference and [Character Card Studio](https://github.com/JGRFW/ComfyUI-CharacterCardStudio) is a separate node integration. Neither replaces private browser draft recovery or navigation. We kept the existing modules and [Lucide](https://github.com/lucide-icons/lucide) symbols. These checks use original geometric artwork and verify local file handling. They do not claim a model-generated portrait.

## Cast introduction

The public introduction presents a title, description, character action and a carousel link. Our page at `/ai-influencer` uses an original portrait and links to the working `/influencer` screen. At 1440 px the title starts at (240, 350) and the main control at (240, 558). At 390 px the portrait moves behind the title and the action starts at (98, 708). The headline, description, main action and link are within one pixel of the measured boxes at both sizes. The artwork, typography and line breaks are original. Run `node scripts/check-cast-intro.mjs --run PORT` to check the two views, carousel buttons and studio transition.
